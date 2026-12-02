import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IngestionEvents } from '../../src/ingestion/observer.js';
import {
  EVENTS_CHANNEL,
  computeOdds,
  createKeeperListener,
  createOddsListener,
  createPubSubListener,
  rebuildOddsCache,
} from '../../src/ingestion/postCommit.js';

const M = '0x' + 'a'.repeat(40);
const U = '0x' + 'C'.repeat(40);
const E18 = 10n ** 18n;

class FakeRedis {
  constructor() {
    this.hashes = new Map();
    this.messages = [];
  }
  async hset(key, fields) {
    this.hashes.set(key, { ...(this.hashes.get(key) ?? {}), ...fields });
  }
  async publish(channel, message) {
    this.messages.push({ channel, ...JSON.parse(message) });
  }
}

const market = (over = {}) => ({
  totalInFavor: (3n * E18).toString(),
  totalAgainst: E18.toString(),
  participants: 5,
  attestationCount: 0,
  ...over,
});

const fakeRepo = (markets) => ({
  findMarketById: async (id) => markets[id] ?? null,
  listPoolTotals: async () => Object.entries(markets).map(([id, m]) => ({ marketId: Number(id), ...m })),
  getCheckpoint: async () => 99,
});

let log = 0;
const ev = (name, args = {}, { marketId = 12, applied = true, blockNumber = 10 } = {}) => ({
  name,
  marketId,
  applied,
  event: { name, args, blockNumber, logIndex: log++, txHash: '0x' + 'f'.repeat(64) },
});

// ---------------------------------------------------------------- odds

test('computeOdds matches the REDIS.md example', () => {
  assert.deepEqual(computeOdds(market(), 7123456), {
    totalInFavor: '3000000000000000000',
    totalAgainst: '1000000000000000000',
    totalPool: '4000000000000000000',
    participants: '5',
    multiplierInFavor: '1333333333333333333',
    multiplierAgainst: '4000000000000000000',
    updatedBlock: '7123456',
  });
});

test('an empty side has multiplier "0"', () => {
  const odds = computeOdds(market({ totalAgainst: '0' }), 1);
  assert.equal(odds.multiplierAgainst, '0');
  assert.equal(odds.multiplierInFavor, E18.toString());
});

test('odds listener writes one hash per touched market and publishes odds:updated', async () => {
  const redis = new FakeRedis();
  const listener = createOddsListener({ repo: fakeRepo({ 12: market() }), redis });
  await listener([
    ev('StakePlaced', {}, { blockNumber: 10 }),
    ev('StakePlaced', {}, { blockNumber: 11 }),
    ev('MarketClosed'),
  ]);
  assert.equal(redis.hashes.get('market:12:odds').updatedBlock, '11');
  assert.equal(redis.messages.length, 1);
  assert.equal(redis.messages[0].channel, EVENTS_CHANNEL);
  assert.equal(redis.messages[0].type, 'odds:updated');
  assert.equal(redis.messages[0].marketId, '12');
  assert.equal(redis.messages[0].data.totalPool, '4000000000000000000');
});

test('odds listener initialises the hash of a new market', async () => {
  const redis = new FakeRedis();
  await createOddsListener({ repo: fakeRepo({ 3: market({ totalInFavor: '0', totalAgainst: '0', participants: 0 }) }), redis })([
    ev('MarketCreated', {}, { marketId: 3 }),
  ]);
  assert.equal(redis.hashes.get('market:3:odds').totalPool, '0');
});

test('replayed or ignored events write nothing', async () => {
  const redis = new FakeRedis();
  const repo = fakeRepo({ 12: market() });
  const applied = [ev('StakePlaced', {}, { applied: false }), ev('StakePlaced', {}, { marketId: null })];
  await createOddsListener({ repo, redis })(applied);
  await createPubSubListener({ repo, redis })(applied);
  assert.equal(redis.hashes.size, 0);
  assert.equal(redis.messages.length, 0);
});

// ---------------------------------------------------------------- pub/sub

test('pub/sub messages follow the REDIS.md envelope and data', async () => {
  const redis = new FakeRedis();
  await createPubSubListener({ repo: fakeRepo({ 12: market({ attestationCount: 2 }) }), redis })([
    ev('MarketCreated', { marketAddress: M }),
    ev('StakePlaced', { user: U, position: 1, amount: 5n * E18 }, { blockNumber: 20 }),
    ev('MarketClosed'),
    ev('AttestSubmitted', { oracle: U, isAboveThreshold: true }),
    ev('AttestSubmitted', { oracle: M, isAboveThreshold: true }),
    ev('MarketResolved', { winningOutcome: 0 }),
    ev('PayoutClaimed', { user: U, amount: 1n }),
  ]);
  const m = redis.messages;
  assert.deepEqual(m.map((x) => x.type), [
    'market:stateChanged',
    'stake:confirmed',
    'market:stateChanged',
    'oracle:attested',
    'oracle:attested',
    'market:stateChanged',
  ]);
  assert.deepEqual(m[0].data, { state: 'OPEN' });
  assert.deepEqual(m[1], {
    channel: EVENTS_CHANNEL,
    type: 'stake:confirmed',
    marketId: '12',
    blockNumber: 20,
    txHash: '0x' + 'f'.repeat(64),
    data: { userAddress: U.toLowerCase(), outcome: 'AGAINST', amount: (5n * E18).toString() },
  });
  assert.deepEqual(m[2].data, { state: 'PENDING' });
  assert.deepEqual([m[3].data.attestationCount, m[4].data.attestationCount], [1, 2]);
  assert.deepEqual(m[5].data, { state: 'RESOLVED', winningOutcome: 'IN_FAVOR' });
});

test('cancellation carries the reason', async () => {
  const redis = new FakeRedis();
  await createPubSubListener({ repo: fakeRepo({}), redis })([ev('MarketCancelled', { reason: 'timeout' })]);
  assert.deepEqual(redis.messages[0].data, { state: 'CANCELLED', cancelReason: 'timeout' });
});

// ---------------------------------------------------------------- keeper, rebuild, observer

test('keeper listener schedules jobs for new markets', async () => {
  const added = [];
  const queue = { add: async (name, data, opts) => added.push(opts.jobId) };
  await createKeeperListener({ queue })([ev('MarketCreated', { marketAddress: M, deadline: 1n, resolutionDeadline: 2n })]);
  assert.deepEqual(added, [`close-${M}`, `timeout-${M}`]);
});

test('rebuild writes every market with the checkpoint as updatedBlock', async () => {
  const redis = new FakeRedis();
  const n = await rebuildOddsCache({ repo: fakeRepo({ 1: market(), 2: market({ totalInFavor: '0' }) }), redis });
  assert.equal(n, 2);
  assert.equal(redis.hashes.get('market:1:odds').updatedBlock, '99');
  assert.equal(redis.hashes.get('market:2:odds').multiplierInFavor, '0');
});

test('observer awaits listeners in order and passes the range', async () => {
  const bus = new IngestionEvents();
  const seen = [];
  bus.onCommitted(async (applied, range) => {
    await new Promise((r) => setTimeout(r, 5));
    seen.push(['a', applied.length, range.toBlock]);
  });
  bus.onCommitted(async () => seen.push(['b']));
  await bus.notify([1, 2], { fromBlock: 0, toBlock: 9 });
  assert.deepEqual(seen, [['a', 2, 9], ['b']]);
});

test('a failing listener does not stop the others, and its error is reported', async () => {
  const bus = new IngestionEvents();
  let keeperRan = false;
  bus.onCommitted(async () => {
    throw new Error('redis down');
  });
  bus.onCommitted(async () => {
    keeperRan = true;
  });
  await assert.rejects(bus.notify([], { fromBlock: 0, toBlock: 0 }), /redis down/);
  assert.ok(keeperRan);

  bus.onCommitted(async () => {
    throw new Error('second');
  });
  await assert.rejects(bus.notify([], { fromBlock: 0, toBlock: 0 }), AggregateError);
});
