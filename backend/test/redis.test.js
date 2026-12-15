// Tests of the Redis layer (src/redis). The unit tests always run; the
// integration tests need a real Redis. Use a dedicated database index: the
// tests only touch market ids >= 900001 and a random test channel.
//   TEST_REDIS_URL=redis://localhost:6379/15 npm test
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as r from '../src/redis/index.js';

const ETH = 10n ** 18n;
const TX = `0x${'ab'.repeat(32)}`;
const ADDR = '0xAbCdEf0000000000000000000000000000000001';
const source = { marketId: 12, blockNumber: 7123456, txHash: TX };

describe('keys', () => {
  test('build the REDIS.md names and reject invalid ids', () => {
    assert.equal(r.oddsKey(12), 'market:12:odds');
    assert.equal(r.oddsKey('12'), 'market:12:odds');
    assert.equal(r.socketRoom(12), 'market:12');
    assert.equal(r.siweNonceKey('abcd1234'), 'siwe:nonce:abcd1234');
    for (const bad of [undefined, null, 0, -1, 1.5, '012', 'abc', '']) {
      assert.throws(() => r.oddsKey(bad), TypeError, String(bad));
    }
    assert.throws(() => r.siweNonceKey('short'), TypeError);
  });
});

describe('odds', () => {
  test('computeOdds matches the REDIS.md example', () => {
    const odds = r.computeOdds({ totalInFavor: 3n * ETH, totalAgainst: `${ETH}`, participants: 5 }, 7123456);
    assert.deepEqual(odds, {
      totalInFavor: '3000000000000000000',
      totalAgainst: '1000000000000000000',
      totalPool: '4000000000000000000',
      participants: 5,
      multiplierInFavor: '1333333333333333333',
      multiplierAgainst: '4000000000000000000',
      updatedBlock: 7123456,
    });
  });

  test('empty side has multiplier 0, invalid totals are rejected', () => {
    const odds = r.computeOdds({ totalInFavor: '0', totalAgainst: '0', participants: 0 }, 0);
    assert.equal(odds.multiplierInFavor, '0');
    assert.equal(odds.multiplierAgainst, '0');
    assert.throws(() => r.computeOdds({ totalInFavor: '-1', totalAgainst: '0', participants: 0 }, 0), TypeError);
    assert.throws(() => r.computeOdds({ totalInFavor: '1.5', totalAgainst: '0', participants: 0 }, 0), TypeError);
  });

  test('normalizeOdds types a Redis hash and checks the pool sum', () => {
    const hash = { totalInFavor: '3', totalAgainst: '1', totalPool: '4', participants: '2',
      multiplierInFavor: '1', multiplierAgainst: '4', updatedBlock: '10' };
    const odds = r.normalizeOdds(hash);
    assert.equal(odds.participants, 2);
    assert.equal(odds.updatedBlock, 10);
    assert.throws(() => r.normalizeOdds({ ...hash, totalPool: '5' }), RangeError);
    assert.throws(() => r.normalizeOdds({ ...hash, updatedBlock: undefined }), /Missing odds fields: updatedBlock/);
  });

  // Same formula as the Strategy mirror exported from the contracts
  const sharedDir = new URL('../../shared/', import.meta.url);
  test('payoutMultiplier matches shared/payout.js', { skip: !existsSync(sharedDir) && 'shared/ not found' }, async () => {
    const shared = await import(new URL('payout.js', sharedDir));
    const vectors = JSON.parse(readFileSync(new URL('test-vectors/payouts.json', sharedDir), 'utf8'));
    for (const v of vectors.cases) {
      assert.equal(r.payoutMultiplier(v.winningPool, v.totalPool), shared.payoutMultiplier(v.winningPool, v.totalPool), v.name);
    }
  });
});

describe('market events', () => {
  test('createMarketEvent normalizes every type', () => {
    const stake = r.createMarketEvent('stake:confirmed', source, { userAddress: ADDR, outcome: 0, amount: 5n * ETH });
    assert.deepEqual(stake, {
      type: 'stake:confirmed',
      marketId: '12',
      blockNumber: 7123456,
      txHash: TX,
      data: { userAddress: ADDR.toLowerCase(), outcome: 'IN_FAVOR', amount: '5000000000000000000' },
    });

    const odds = r.computeOdds({ totalInFavor: '3', totalAgainst: '1', participants: 2 }, 7123456);
    assert.deepEqual(r.createMarketEvent('odds:updated', source, odds).data, odds);

    const attest = r.createMarketEvent('oracle:attested', source, {
      oracleAddress: ADDR, isAboveThreshold: true, attestationCount: 2,
    });
    assert.equal(attest.data.attestationCount, 2);

    const resolved = r.createMarketEvent('market:stateChanged', source, { state: 'RESOLVED', winningOutcome: 1 });
    assert.deepEqual(resolved.data, { state: 'RESOLVED', winningOutcome: 'AGAINST' });
    const cancelled = r.createMarketEvent('market:stateChanged', source, { state: 'CANCELLED', cancelReason: 'Timeout' });
    assert.deepEqual(cancelled.data, { state: 'CANCELLED', cancelReason: 'Timeout' });
  });

  test('createMarketEvent rejects invalid envelopes', () => {
    const stakeData = { userAddress: ADDR, outcome: 'AGAINST', amount: '1' };
    assert.throws(() => r.createMarketEvent('stake:placed', source, stakeData), /Unknown market event type/);
    assert.throws(() => r.createMarketEvent('stake:confirmed', { ...source, marketId: undefined }, stakeData), TypeError);
    assert.throws(() => r.createMarketEvent('stake:confirmed', { ...source, txHash: '0x12' }, stakeData), TypeError);
    assert.throws(() => r.createMarketEvent('stake:confirmed', source, { ...stakeData, userAddress: '0x1' }), TypeError);
    assert.throws(() => r.createMarketEvent('stake:confirmed', source, { ...stakeData, amount: '-1' }), TypeError);
    assert.throws(() => r.createMarketEvent('oracle:attested', source, {
      oracleAddress: ADDR, isAboveThreshold: 'yes', attestationCount: 1,
    }), TypeError);
    assert.throws(() => r.createMarketEvent('market:stateChanged', source, { state: 'RESOLVED' }), TypeError);
    assert.throws(() => r.createMarketEvent('market:stateChanged', source, { state: 'DRAFT' }), TypeError);
  });

  test('parseMarketEvent round trip and malformed messages', () => {
    const event = r.createMarketEvent('market:stateChanged', source, { state: 'PENDING' });
    assert.deepEqual(r.parseMarketEvent(JSON.stringify(event)), event);
    assert.throws(() => r.parseMarketEvent('not json'), SyntaxError);
    assert.throws(() => r.parseMarketEvent('null'), TypeError);
  });

  test('forwardToSocketIo emits type and data to the market room and broadcasts market:event', () => {
    const sent = [];
    const io = {
      to: (room) => ({ emit: (name, data) => sent.push({ room, name, data }) }),
      emit: (name, data) => sent.push({ room: '*', name, data }),
    };
    const event = r.createMarketEvent('market:stateChanged', source, { state: 'PENDING' });
    r.forwardToSocketIo(io)(event);
    const data = { state: 'PENDING', marketId: '12', txHash: TX, blockNumber: 7123456 };
    assert.deepEqual(sent, [
      { room: 'market:12', name: 'market:stateChanged', data },
      { room: '*', name: 'market:event', data: { type: 'market:stateChanged', ...data } },
    ]);
  });

  test('forwardToSocketIo also broadcasts stake:confirmed to every client (live ticker)', () => {
    const sent = [];
    const io = {
      to: (room) => ({ emit: (name, data) => sent.push({ room, name, data }) }),
      emit: (name, data) => sent.push({ room: '*', name, data }),
    };
    const event = r.createMarketEvent('stake:confirmed', source, { userAddress: ADDR, outcome: 'IN_FAVOR', amount: '1' });
    r.forwardToSocketIo(io)(event);
    assert.deepEqual(sent.map(({ room, name }) => [room, name]), [
      ['market:12', 'stake:confirmed'],
      ['*', 'activity:stake'],
      ['*', 'market:event'],
    ]);
    assert.deepEqual(sent[1].data, sent[0].data);
  });
});

const url = process.env.TEST_REDIS_URL;

describe('redis integration', { skip: !url && 'set TEST_REDIS_URL to run them' }, () => {
  const IDS = [900001, 900002, 900003];
  const CHANNEL = `market-events:test:${process.pid}:${Date.now()}`;
  let redis;

  const cleanup = () => redis.del(...IDS.map(r.oddsKey));

  before(async () => {
    process.env.REDIS_URL = url; // used by the subscriber connection
    redis = r.createRedis(url);
    await cleanup();
  });

  after(async () => {
    await cleanup();
    await redis.quit();
  });

  test('writeOdds / readOdds round trip, miss is null', async () => {
    const odds = r.computeOdds({ totalInFavor: 3n * ETH, totalAgainst: ETH, participants: 5 }, 42);
    assert.deepEqual(await r.writeOdds(IDS[0], odds, redis), odds);
    assert.deepEqual(await r.readOdds(IDS[0], redis), odds);
    assert.equal((await redis.hget(r.oddsKey(IDS[0]), 'totalPool')), '4000000000000000000');
    assert.equal(await r.readOdds(IDS[1], redis), null);
  });

  test('an incomplete hash counts as a miss', async () => {
    await redis.hset(r.oddsKey(IDS[2]), 'totalPool', '1');
    assert.equal(await r.readOdds(IDS[2], redis), null);
    await redis.del(r.oddsKey(IDS[2]));
  });

  test('readOddsMany returns hits and misses in one call', async () => {
    const many = await r.readOddsMany([IDS[0], `${IDS[1]}`], redis);
    assert.equal(many.get(`${IDS[0]}`).participants, 5);
    assert.equal(many.get(`${IDS[1]}`), null);
    assert.equal((await r.readOddsMany([], redis)).size, 0);
  });

  test('readOddsOrLoad writes back on a miss but never overwrites', async () => {
    let loads = 0;
    const load = async (id) => {
      loads += 1;
      return id === `${IDS[1]}` ? { totalInFavor: '0', totalAgainst: `${ETH}`, participants: 1, updatedBlock: 50 } : null;
    };
    const loaded = await r.readOddsOrLoad(IDS[1], load, redis);
    assert.equal(loaded.multiplierAgainst, '1000000000000000000');
    assert.deepEqual(await r.readOdds(IDS[1], redis), loaded);
    // hit: no reload
    await r.readOddsOrLoad(IDS[1], load, redis);
    assert.equal(loads, 1);
    // unknown market
    assert.equal(await r.readOddsOrLoad(IDS[2], load, redis), null);
    assert.equal(await redis.exists(r.oddsKey(IDS[2])), 0);
  });

  test('readOddsOrLoad keeps a value written meanwhile by the ingestion engine', async () => {
    const newer = r.computeOdds({ totalInFavor: `${2n * ETH}`, totalAgainst: '0', participants: 2 }, 99);
    const load = async (id) => {
      // the ingestion engine writes while the API is reading PostgreSQL
      await r.writeOdds(id, newer, redis);
      return { totalInFavor: `${ETH}`, totalAgainst: '0', participants: 1, updatedBlock: 98 };
    };
    assert.deepEqual(await r.readOddsOrLoad(IDS[2], load, redis), newer);
    assert.deepEqual(await r.readOdds(IDS[2], redis), newer);
  });

  test('rebuildOdds writes every market in one pipeline', async () => {
    const n = await r.rebuildOdds(
      [
        { marketId: IDS[0], totalInFavor: '1', totalAgainst: '1', participants: 2 },
        { marketId: IDS[1], totalInFavor: '0', totalAgainst: '0', participants: 0 },
      ],
      123,
      redis,
    );
    assert.equal(n, 2);
    assert.equal((await r.readOdds(IDS[0], redis)).multiplierInFavor, '2000000000000000000');
    assert.equal((await r.readOdds(IDS[1], redis)).updatedBlock, 123);
    assert.equal(await r.rebuildOdds([], 0, redis), 0);
  });

  test('publish / subscribe: valid messages reach the handler, invalid ones onError', async () => {
    const received = [];
    const errors = [];
    let resolveDone;
    const done = new Promise((resolve) => (resolveDone = resolve));

    const unsubscribe = await r.subscribeMarketEvents(
      (event) => {
        received.push(event);
        if (event.data.state === 'RESOLVED') resolveDone();
      },
      { channel: CHANNEL, onError: (err) => errors.push(err) },
    );
    const opts = { redis, channel: CHANNEL };

    const stake = r.createMarketEvent('stake:confirmed', source, { userAddress: ADDR, outcome: 'IN_FAVOR', amount: '1' });
    assert.equal(await r.publishMarketEvent(stake, opts), 1);
    await redis.publish(CHANNEL, 'not json');
    await redis.publish(CHANNEL, JSON.stringify({ ...stake, type: 'unknown' }));
    await r.publishMarketEvent(r.createMarketEvent('market:stateChanged', source, { state: 'RESOLVED', winningOutcome: 0 }), opts);
    await done;

    assert.deepEqual(received.map((e) => e.type), ['stake:confirmed', 'market:stateChanged']);
    assert.deepEqual(received[0], stake);
    assert.equal(errors.length, 2);

    await unsubscribe();
    assert.equal(await r.publishMarketEvent(stake, opts), 0);
  });

  test('publishMarketEvent refuses an invalid event', async () => {
    await assert.rejects(r.publishMarketEvent({ type: 'odds:updated', ...source, data: {} }, { redis, channel: CHANNEL }), TypeError);
  });
});
