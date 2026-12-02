/**
 * Keeper job definitions (see backend/db/REDIS.md, "Job queue: keeper").
 *
 * Producer side: used by the ingestion engine when MarketCreated is stored,
 * and by the Keeper at startup to re-add the jobs of active markets.
 */

export const QUEUE_NAME = 'keeper';

/** 15 s after the on-chain deadline: covers one Sepolia slot (12 s). */
export const MARGIN_MS = 15_000;

export const JOB = Object.freeze({
  CLOSE: 'close-market',
  TIMEOUT: 'cancel-timeout',
});

/** Options shared by every job: retries, backoff and cleanup from REDIS.md. */
export const JOB_OPTIONS = Object.freeze({
  attempts: 5,
  backoff: { type: 'exponential', delay: 30_000 },
  removeOnComplete: { age: 86_400 },
  removeOnFail: { age: 604_800 },
});

// BullMQ custom ids must not contain ':'
export const closeJobId = (contractAddress) => `close-${contractAddress.toLowerCase()}`;
export const timeoutJobId = (contractAddress) => `timeout-${contractAddress.toLowerCase()}`;

/** Unix seconds (bigint/number, as in MarketCreated) or Date -> milliseconds. */
function toMs(value) {
  if (value instanceof Date) return value.getTime();
  return Number(value) * 1000;
}

/**
 * Adds the close and timeout jobs of a market. Safe to call more than once:
 * BullMQ ignores a job whose jobId is already in the queue.
 *
 * @param {{ add: Function }} queue  BullMQ Queue
 * @param {{ marketId: number|string, contractAddress: string,
 *           deadline: bigint|number|Date, resolutionDeadline: bigint|number|Date }} market
 * @param {{ close?: boolean, timeout?: boolean, now?: number, jobOptions?: object }} [options]
 *   close/timeout: which jobs to add (default both); now, jobOptions: for tests
 */
export async function scheduleMarketJobs(
  queue,
  market,
  { close = true, timeout = true, now = Date.now(), jobOptions = JOB_OPTIONS } = {},
) {
  const contractAddress = market.contractAddress.toLowerCase();
  const data = { marketId: String(market.marketId), contractAddress };
  const delayUntil = (value) => Math.max(0, toMs(value) + MARGIN_MS - now);

  const added = [];
  if (close) {
    added.push(
      await queue.add(JOB.CLOSE, data, {
        ...jobOptions,
        jobId: closeJobId(contractAddress),
        delay: delayUntil(market.deadline),
      }),
    );
  }
  if (timeout) {
    added.push(
      await queue.add(JOB.TIMEOUT, data, {
        ...jobOptions,
        jobId: timeoutJobId(contractAddress),
        delay: delayUntil(market.resolutionDeadline),
      }),
    );
  }
  return added;
}

/**
 * Startup recovery: re-adds the jobs of every OPEN or PENDING market stored in
 * PostgreSQL (e.g. if Redis lost its data). Fixed jobIds prevent duplicates.
 * An OPEN market needs both jobs, a PENDING one only the timeout.
 *
 * @param {{ add: Function }} queue
 * @param {{ listActiveMarkets: Function }} repo
 * @returns {Promise<number>} number of markets processed
 */
export async function recoverJobs(queue, repo, { now = Date.now() } = {}) {
  const markets = await repo.listActiveMarkets();
  for (const m of markets) {
    await scheduleMarketJobs(
      queue,
      { marketId: m.id, contractAddress: m.contractAddress, deadline: m.deadline, resolutionDeadline: m.resolutionDeadline },
      { close: m.state === 'OPEN', timeout: true, now },
    );
  }
  return markets.length;
}

/**
 * Post-commit hook for the ingestion engine: schedules the jobs of every
 * market created in a committed block range.
 * @param {{ add: Function }} queue
 * @param {{ name: string, marketId: number|null, applied: boolean, event: { args: object } }[]} applied
 */
export async function scheduleCreatedMarkets(queue, applied) {
  for (const a of applied) {
    if (a.name !== 'MarketCreated' || !a.applied) continue;
    await scheduleMarketJobs(queue, {
      marketId: a.marketId,
      contractAddress: a.event.args.marketAddress,
      deadline: a.event.args.deadline,
      resolutionDeadline: a.event.args.resolutionDeadline,
    });
  }
}
