import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  JOB,
  JOB_OPTIONS,
  MARGIN_MS,
  closeJobId,
  recoverJobs,
  scheduleCreatedMarkets,
  scheduleMarketJobs,
  timeoutJobId,
} from '../../src/keeper/jobs.js';
import { createProcessor } from '../../src/keeper/processor.js';

const ADDR = '0x' + 'A'.repeat(40);
const addr = ADDR.toLowerCase();
const NOW = 1_800_000_000_000; // ms
const silent = { info() {}, error() {} };

/** Records queue.add calls and, like BullMQ, ignores an existing jobId. */
class FakeQueue {
  constructor() {
    this.jobs = new Map();
    this.calls = 0;
  }
  async add(name, data, opts) {
    this.calls += 1;
    if (!this.jobs.has(opts.jobId)) this.jobs.set(opts.jobId, { name, data, opts });
    return this.jobs.get(opts.jobId);
  }
}

/** Ethers-like CampusMarket contract with a fake chain clock. */
function fakeMarket({ state = 0, deadline = 100, resolutionDeadline = 200, now = 150, txReverts = false } = {}) {
  const market = { state, sent: [], chain: { now } };
  const fn = (name, check, next) => {
    const call = async () => {
      market.sent.push(name);
      return {
        hash: '0x' + 'e'.repeat(64),
        wait: async () => {
          if (txReverts) throw Object.assign(new Error('execution reverted'), { code: 'CALL_EXCEPTION' });
          market.state = next;
          return { status: 1, blockNumber: 42 };
        },
      };
    };
    call.staticCall = async () => {
      const reason = check();
      if (reason) throw Object.assign(new Error(`execution reverted: ${reason}`), { code: 'CALL_EXCEPTION' });
    };
    return call;
  };
  market.currentState = async () => BigInt(market.state);
  market.closeMarket = fn('closeMarket', () => (market.chain.now < deadline ? 'deadline not reached' : null), 1);
  market.cancelMarketDueToTimeout = fn(
    'cancelMarketDueToTimeout',
    () => (market.chain.now <= resolutionDeadline ? 'timeout not reached' : null),
    3,
  );
  return market;
}

const job = (name, extra = {}) => ({ name, data: { marketId: '12', contractAddress: addr }, ...extra });

// ---------------------------------------------------------------- scheduling

test('schedules close and timeout jobs with REDIS.md ids, delays and options', async () => {
  const queue = new FakeQueue();
  const deadline = BigInt(NOW / 1000 + 3600); // in one hour, Unix seconds
  const resolutionDeadline = BigInt(NOW / 1000 + 86_400);
  await scheduleMarketJobs(queue, { marketId: 12, contractAddress: ADDR, deadline, resolutionDeadline }, { now: NOW });

  const close = queue.jobs.get(`close-${addr}`);
  const timeout = queue.jobs.get(`timeout-${addr}`);
  assert.equal(close.name, JOB.CLOSE);
  assert.equal(timeout.name, JOB.TIMEOUT);
  assert.deepEqual(close.data, { marketId: '12', contractAddress: addr });
  assert.equal(close.opts.delay, 3_600_000 + MARGIN_MS);
  assert.equal(timeout.opts.delay, 86_400_000 + MARGIN_MS);
  assert.equal(close.opts.attempts, JOB_OPTIONS.attempts);
  assert.deepEqual(close.opts.backoff, { type: 'exponential', delay: 30_000 });
  assert.ok(!close.opts.jobId.includes(':'));
});

test('a deadline already in the past gives delay 0', async () => {
  const queue = new FakeQueue();
  await scheduleMarketJobs(queue, { marketId: 1, contractAddress: ADDR, deadline: 1n, resolutionDeadline: 2n }, { now: NOW });
  assert.equal(queue.jobs.get(closeJobId(ADDR)).opts.delay, 0);
});

test('scheduling twice does not duplicate jobs', async () => {
  const queue = new FakeQueue();
  const market = { marketId: 1, contractAddress: ADDR, deadline: 10n, resolutionDeadline: 20n };
  await scheduleMarketJobs(queue, market, { now: NOW });
  await scheduleMarketJobs(queue, market, { now: NOW });
  assert.equal(queue.calls, 4);
  assert.equal(queue.jobs.size, 2);
});

test('recovery adds both jobs for OPEN markets and only the timeout for PENDING ones', async () => {
  const queue = new FakeQueue();
  const other = '0x' + 'b'.repeat(40);
  const repo = {
    listActiveMarkets: async () => [
      { id: 1, contractAddress: addr, state: 'OPEN', deadline: new Date(NOW + 1000), resolutionDeadline: new Date(NOW + 5000) },
      { id: 2, contractAddress: other, state: 'PENDING', deadline: new Date(NOW - 1000), resolutionDeadline: new Date(NOW + 9000) },
    ],
  };
  assert.equal(await recoverJobs(queue, repo, { now: NOW }), 2);
  assert.deepEqual([...queue.jobs.keys()].sort(), [closeJobId(addr), timeoutJobId(addr), timeoutJobId(other)].sort());
  assert.equal(queue.jobs.get(closeJobId(addr)).opts.delay, 1000 + MARGIN_MS);
});

test('ingestion hook schedules only newly applied MarketCreated events', async () => {
  const queue = new FakeQueue();
  const created = (applied, a) => ({
    name: 'MarketCreated',
    marketId: 7,
    applied,
    event: { args: { marketAddress: a, deadline: 10n, resolutionDeadline: 20n } },
  });
  await scheduleCreatedMarkets(queue, [
    created(true, ADDR),
    created(false, '0x' + 'b'.repeat(40)), // replayed or without draft
    { name: 'StakePlaced', marketId: 7, applied: true, event: { args: {} } },
  ]);
  assert.deepEqual([...queue.jobs.keys()], [closeJobId(ADDR), timeoutJobId(ADDR)]);
  assert.equal(queue.jobs.get(closeJobId(ADDR)).data.marketId, '7');
});

// ---------------------------------------------------------------- processor

test('closes an OPEN market after its deadline', async () => {
  const market = fakeMarket({ state: 0, deadline: 100, now: 150 });
  const result = await createProcessor({ getMarket: () => market, logger: silent })(job(JOB.CLOSE));
  assert.deepEqual(market.sent, ['closeMarket']);
  assert.equal(result.skipped, false);
  assert.equal(result.blockNumber, 42);
  assert.equal(market.state, 1);
});

test('does nothing if the market was already closed by someone else', async () => {
  const market = fakeMarket({ state: 1 });
  const result = await createProcessor({ getMarket: () => market, logger: silent })(job(JOB.CLOSE));
  assert.deepEqual(result, { skipped: true, state: 'PENDING' });
  assert.deepEqual(market.sent, []);
});

test('throws without sending if the chain deadline is not reached yet (BullMQ retries)', async () => {
  const market = fakeMarket({ state: 0, deadline: 200, now: 150 });
  await assert.rejects(createProcessor({ getMarket: () => market, logger: silent })(job(JOB.CLOSE)), /deadline not reached/);
  assert.deepEqual(market.sent, []);
});

test('cancels a PENDING market after resolutionDeadline', async () => {
  const market = fakeMarket({ state: 1, resolutionDeadline: 200, now: 201 });
  const result = await createProcessor({ getMarket: () => market, logger: silent })(job(JOB.TIMEOUT));
  assert.deepEqual(market.sent, ['cancelMarketDueToTimeout']);
  assert.equal(result.skipped, false);
});

test('timeout job skips a market that reached quorum', async () => {
  const market = fakeMarket({ state: 2 });
  const result = await createProcessor({ getMarket: () => market, logger: silent })(job(JOB.TIMEOUT));
  assert.deepEqual(result, { skipped: true, state: 'RESOLVED' });
});

test('timeout requires block.timestamp > resolutionDeadline, not >=', async () => {
  const market = fakeMarket({ state: 1, resolutionDeadline: 200, now: 200 });
  await assert.rejects(createProcessor({ getMarket: () => market, logger: silent })(job(JOB.TIMEOUT)), /timeout not reached/);
});

test('a reverted transaction fails the attempt; the retry then finds the new state', async () => {
  const market = fakeMarket({ state: 0, txReverts: true });
  const process = createProcessor({ getMarket: () => market, logger: silent });
  await assert.rejects(process(job(JOB.CLOSE)), /reverted/);
  market.state = 1; // someone else closed it in the meantime
  assert.deepEqual(await process(job(JOB.CLOSE)), { skipped: true, state: 'PENDING' });
});

test('unknown job names are rejected', async () => {
  await assert.rejects(createProcessor({ getMarket: () => fakeMarket(), logger: silent })(job('other')), /Unknown keeper job/);
});

// ---------------------------------------------------------------- real BullMQ (optional)

const REDIS = process.env.TEST_REDIS_URL;
test('end-to-end with a real Redis: delayed job runs once and retries', { skip: !REDIS && 'set TEST_REDIS_URL' }, async () => {
  const { Queue, Worker, QueueEvents } = await import('bullmq');
  const { default: IORedis } = await import('ioredis');
  const conns = [];
  const conn = () => {
    const c = new IORedis(REDIS, { maxRetriesPerRequest: null });
    conns.push(c);
    return c;
  };
  const name = `keeper-test-${Date.now()}`;
  const queue = new Queue(name, { connection: conn() });
  const events = new QueueEvents(name, { connection: conn() });

  // chain clock reaches the deadline only on the 2nd attempt
  const market = fakeMarket({ state: 0, deadline: 100, now: 50 });
  let attempts = 0;
  const processor = createProcessor({ getMarket: () => market, logger: silent });
  const worker = new Worker(
    name,
    async (j) => {
      attempts += 1;
      if (attempts === 2) market.chain.now = 150;
      return processor(j);
    },
    { connection: conn(), concurrency: 1 },
  );

  const fast = { ...JOB_OPTIONS, backoff: { type: 'fixed', delay: 100 } };
  const nowSec = Math.floor(Date.now() / 1000);
  const market0 = { marketId: 1, contractAddress: ADDR, deadline: BigInt(nowSec - 15), resolutionDeadline: BigInt(nowSec + 3600) };
  const done = new Promise((resolve) => events.on('completed', ({ returnvalue }) => resolve(returnvalue)));
  await events.waitUntilReady();
  await scheduleMarketJobs(queue, market0, { timeout: false, jobOptions: fast });
  await scheduleMarketJobs(queue, market0, { timeout: false, jobOptions: fast }); // duplicate, ignored
  const result = await done;

  assert.equal(attempts, 2);
  assert.equal((typeof result === 'string' ? JSON.parse(result) : result).skipped, false);
  assert.deepEqual(market.sent.filter((s) => s === 'closeMarket').length, 1);
  assert.equal(await queue.getJobCountByTypes('delayed', 'waiting', 'active'), 0);

  await worker.close();
  await events.close();
  await queue.obliterate({ force: true });
  await queue.close();
  for (const c of conns) c.disconnect();
});
