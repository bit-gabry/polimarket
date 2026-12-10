import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryChainAdapter } from '../../src/ingestion/adapter/InMemoryChainAdapter.js';
import { startIngestion, syncOnce } from '../../src/ingestion/catchUp.js';

const FACTORY = '0x' + 'f'.repeat(40);
const MARKET = '0x' + 'a'.repeat(40);
const OTHER = '0x' + 'b'.repeat(40);

/**
 * In-memory stand-in for Davide's repositories with the same contract:
 * ingestBlockRange stores events and checkpoint atomically and ignores
 * duplicates on (txHash, logIndex).
 */
class FakeRepo {
  constructor() {
    this.checkpoints = new Map();
    this.rows = new Map(); // `${txHash}:${logIndex}` -> event
    this.transactions = [];
    this.failOnToBlock = null; // simulate a crash inside the transaction
  }
  async getCheckpoint(stream) {
    return this.checkpoints.get(stream) ?? null;
  }
  async ingestBlockRange({ stream, toBlock, events }) {
    const rows = new Map(this.rows); // work on a copy = transaction
    const applied = [];
    for (const e of [...events].sort((a, b) => a.blockNumber - b.blockNumber || a.logIndex - b.logIndex)) {
      const key = `${e.txHash}:${e.logIndex}`;
      const isNew = !rows.has(key);
      rows.set(key, e);
      applied.push({ name: e.name, marketId: 1, applied: isNew, event: e });
    }
    if (this.failOnToBlock === toBlock) {
      this.failOnToBlock = null;
      throw new Error('crash before COMMIT');
    }
    this.rows = rows; // COMMIT
    this.checkpoints.set(stream, Math.max(this.checkpoints.get(stream) ?? 0, toBlock));
    this.transactions.push({ toBlock, events: events.length });
    return applied;
  }
}

function chainWithHistory() {
  const chain = new InMemoryChainAdapter({ factoryAddress: FACTORY });
  chain.emit({ name: 'MarketCreated', contractAddress: FACTORY, blockNumber: 3, args: { marketAddress: MARKET } });
  chain.emit({ name: 'StakePlaced', contractAddress: MARKET, blockNumber: 3, args: { amount: 5n } });
  chain.emit({ name: 'StakePlaced', contractAddress: MARKET, blockNumber: 12, args: { amount: 7n } });
  chain.emit({ name: 'MarketClosed', contractAddress: MARKET, blockNumber: 25 });
  chain.emit({ name: 'PayoutClaimed', contractAddress: MARKET, blockNumber: 40 });
  chain.setSafeBlock(30);
  return chain;
}

test('first run starts from startBlock and stops at the safe block', async () => {
  const chain = chainWithHistory();
  const repo = new FakeRepo();
  const s = await syncOnce({ adapter: chain, repo, startBlock: 2, rangeSize: 10 });

  assert.deepEqual(s, { fromBlock: 2, toBlock: 30, ranges: 3, events: 4 });
  assert.deepEqual(repo.transactions.map((t) => t.toBlock), [11, 21, 30]);
  assert.equal(await repo.getCheckpoint('campus-markets'), 30);
  assert.equal(repo.rows.size, 4); // block 40 is not finalized yet
});

test('next run restarts from checkpoint + 1', async () => {
  const chain = chainWithHistory();
  const repo = new FakeRepo();
  await syncOnce({ adapter: chain, repo, rangeSize: 100 });
  chain.setSafeBlock(45);
  const s = await syncOnce({ adapter: chain, repo, rangeSize: 100 });

  assert.equal(s.fromBlock, 31);
  assert.equal(s.toBlock, 45);
  assert.equal(repo.rows.size, 5);
});

test('nothing happens when there are no new finalized blocks', async () => {
  const chain = chainWithHistory();
  const repo = new FakeRepo();
  await syncOnce({ adapter: chain, repo });
  const calls = chain.calls.length;
  const s = await syncOnce({ adapter: chain, repo });

  assert.equal(s.ranges, 0);
  assert.equal(chain.calls.length, calls);
});

test('a crash inside a range leaves no gaps and no duplicates (QA3)', async () => {
  const chain = chainWithHistory();
  const repo = new FakeRepo();
  repo.failOnToBlock = 19; // second range [10-19] fails before COMMIT

  await assert.rejects(syncOnce({ adapter: chain, repo, rangeSize: 10 }), /crash/);
  assert.equal(await repo.getCheckpoint('campus-markets'), 9); // first range kept, second not
  assert.equal(repo.rows.size, 2);

  await syncOnce({ adapter: chain, repo, rangeSize: 10 }); // restart
  assert.equal(await repo.getCheckpoint('campus-markets'), 30);
  assert.equal(repo.rows.size, 4);
});

test('replaying ranges already stored creates no duplicates', async () => {
  const chain = chainWithHistory();
  const repo = new FakeRepo();
  await syncOnce({ adapter: chain, repo });
  repo.checkpoints.clear(); // e.g. checkpoint lost: everything is read again

  let replayed;
  await syncOnce({ adapter: chain, repo, onCommitted: async (applied) => (replayed = applied) });
  assert.equal(repo.rows.size, 4);
  assert.ok(replayed.every((a) => a.applied === false));
});

test('market created and staked in the same range is stored in chain order', async () => {
  const chain = chainWithHistory();
  const repo = new FakeRepo();
  let applied;
  await syncOnce({ adapter: chain, repo, rangeSize: 5, startBlock: 0, onCommitted: async (a) => (applied ??= a) });
  assert.deepEqual(applied.map((a) => a.name), ['MarketCreated', 'StakePlaced']);
});

test('market events are read without an address filter', async () => {
  const chain = chainWithHistory();
  chain.emit({ name: 'StakePlaced', contractAddress: OTHER, blockNumber: 5 }); // e.g. a resolved market
  const repo = new FakeRepo();
  await syncOnce({ adapter: chain, repo });
  const marketCall = chain.calls.find((c) => c.method === 'getMarketEvents');
  assert.equal(marketCall.addresses, null);
  assert.equal(repo.rows.size, 5); // the repository decides what to index
});

test('onCommitted runs once per committed range, after the commit', async () => {
  const chain = chainWithHistory();
  const repo = new FakeRepo();
  const seen = [];
  await syncOnce({
    adapter: chain,
    repo,
    rangeSize: 10,
    onCommitted: async (_applied, range) => seen.push([range, await repo.getCheckpoint('campus-markets')]),
  });
  assert.deepEqual(seen, [
    [{ fromBlock: 0, toBlock: 9 }, 9],
    [{ fromBlock: 10, toBlock: 19 }, 19],
    [{ fromBlock: 20, toBlock: 29 }, 29],
    [{ fromBlock: 30, toBlock: 30 }, 30],
  ]);
});

test('an RPC failure moves nothing and the next pass recovers', async () => {
  const chain = chainWithHistory();
  const repo = new FakeRepo();
  chain.failNext = new Error('node down');
  await assert.rejects(syncOnce({ adapter: chain, repo }), /node down/);
  assert.equal(await repo.getCheckpoint('campus-markets'), null);
  await syncOnce({ adapter: chain, repo });
  assert.equal(repo.rows.size, 4);
});

test('startIngestion polls, survives errors and stops cleanly', async () => {
  const chain = chainWithHistory();
  const repo = new FakeRepo();
  chain.failNext = new Error('node down');
  const logs = [];
  const logger = { info: (m) => logs.push(m), error: (m) => logs.push(m) };
  const ingestion = startIngestion({ adapter: chain, repo, pollIntervalMs: 5, logger });

  await new Promise((r) => setTimeout(r, 80));
  await ingestion.stop();

  assert.ok(logs.some((m) => m.includes('pass failed')));
  assert.equal(await repo.getCheckpoint('campus-markets'), 30);
  assert.equal(repo.rows.size, 4);
});

test('empty block ranges are logged only as a heartbeat', async () => {
  const chain = new InMemoryChainAdapter();
  const repo = new FakeRepo();
  const logs = [];
  const logger = { info: (m) => logs.push(m), error: (m) => logs.push(m) };
  const ingestion = startIngestion({ adapter: chain, repo, pollIntervalMs: 5, heartbeatMs: 60_000, logger });
  for (let block = 1; block <= 10; block++) {
    chain.setSafeBlock(block);
    await new Promise((r) => setTimeout(r, 12));
  }
  await ingestion.stop();

  assert.ok(await repo.getCheckpoint('campus-markets') >= 9, 'the checkpoint still advances');
  assert.equal(logs.length, 1, logs.join('\n'));
  assert.match(logs[0], /no new events/);
});
