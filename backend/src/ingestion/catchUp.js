/**
 * Idempotent block catch-up (QA3).
 *
 * Reads the finalized blocks after the stored checkpoint, in ranges of
 * `rangeSize` blocks, and stores each range with repo.ingestBlockRange(), which
 * writes the events AND advances last_processed_block in one SQL transaction.
 *
 * Why nothing is lost or duplicated:
 *  - a range is committed entirely or not at all, so after a crash the next run
 *    restarts exactly from the first block that was not committed;
 *  - every write is idempotent on (tx_hash, log_index), so re-reading a range
 *    that was already stored is harmless;
 *  - only blocks <= the safe (finalized) block are read, so a reorg cannot
 *    remove events that were already stored.
 */

import { INGESTION_STREAM } from '../config/constants.js';

/** sync_state key used when no stream is given. */
export const DEFAULT_STREAM = INGESTION_STREAM;

/**
 * Runs one catch-up pass, up to the current safe block.
 *
 * @param {object} deps
 * @param {import('./adapter/ChainAdapter.js').ChainAdapter} deps.adapter
 * @param {{ getCheckpoint: Function, ingestBlockRange: Function }} deps.repo
 * @param {string}  [deps.stream]      sync_state key
 * @param {number}  [deps.startBlock]  first block to read when there is no checkpoint
 *                                     (the MarketFactory deployment block)
 * @param {number}  [deps.rangeSize]   blocks per SQL transaction
 * @param {(applied: object[], range: { fromBlock: number, toBlock: number }) => Promise<void>} [deps.onCommitted]
 *   called after each committed range (post-commit pipeline: Redis, Pub/Sub, BullMQ)
 * @returns {Promise<{ fromBlock: number, toBlock: number, ranges: number, events: number }>}
 */
export async function syncOnce({
  adapter,
  repo,
  stream = DEFAULT_STREAM,
  startBlock = 0,
  rangeSize = 2000,
  onCommitted,
}) {
  const checkpoint = await repo.getCheckpoint(stream);
  const fromBlock = checkpoint === null ? startBlock : checkpoint + 1;
  const safeBlock = await adapter.getSafeBlockNumber();

  const summary = { fromBlock, toBlock: fromBlock - 1, ranges: 0, events: 0 };
  for (let start = fromBlock; start <= safeBlock; start += rangeSize) {
    const end = Math.min(start + rangeSize - 1, safeBlock);

    // Factory and market logs of the same range: a market created in this range
    // and its first stakes are stored together. ingestBlockRange sorts them by
    // (blockNumber, logIndex), so MarketCreated is applied before its stakes.
    const events = [
      ...(await adapter.getFactoryEvents(start, end)),
      ...(await adapter.getMarketEvents(null, start, end)),
    ];

    const applied = await repo.ingestBlockRange({ stream, toBlock: end, events });

    summary.toBlock = end;
    summary.ranges += 1;
    summary.events += events.length;

    // Runs only after the COMMIT. If it fails, the range stays stored and the
    // error reaches the caller; Redis is rebuilt from PostgreSQL at startup.
    if (onCommitted) await onCommitted(applied, { fromBlock: start, toBlock: end });
  }
  return summary;
}

/**
 * Keeps the read model aligned: runs syncOnce now and then every pollIntervalMs.
 * Errors are logged and retried at the next tick with exponential backoff; the
 * checkpoint guarantees that a failed pass is simply repeated.
 * Run ONE ingestion process per database.
 *
 * @returns {{ stop: () => Promise<void>, done: Promise<void> }}
 */
export function startIngestion({
  pollIntervalMs = 12_000,
  maxBackoffMs = 5 * 60_000,
  heartbeatMs = 60_000,
  logger = console,
  ...deps
}) {
  let stopped = false;
  let lastLog = -Infinity;
  let timer = null;
  let wake = null;
  let failures = 0;

  const sleep = (ms) =>
    new Promise((resolve) => {
      wake = resolve;
      timer = setTimeout(resolve, ms);
    });

  const done = (async () => {
    while (!stopped) {
      try {
        const s = await syncOnce(deps);
        failures = 0;
        // ranges with events are always logged; empty ones only as a heartbeat,
        // otherwise a chain with one block per second fills the logs
        if (s.ranges > 0 && (s.events > 0 || Date.now() - lastLog >= heartbeatMs)) {
          logger.info(
            s.events > 0
              ? `[ingestion] blocks ${s.fromBlock}-${s.toBlock}: ${s.events} events in ${s.ranges} ranges`
              : `[ingestion] synced up to block ${s.toBlock}, no new events`,
          );
          lastLog = Date.now();
        }
      } catch (err) {
        failures += 1;
        logger.error(`[ingestion] pass failed (attempt ${failures}):`, err);
      }
      if (stopped) break;
      const delay = failures === 0 ? pollIntervalMs : Math.min(pollIntervalMs * 2 ** failures, maxBackoffMs);
      await sleep(delay);
    }
  })();

  return {
    done,
    async stop() {
      stopped = true;
      clearTimeout(timer);
      wake?.();
      await done;
    },
  };
}
