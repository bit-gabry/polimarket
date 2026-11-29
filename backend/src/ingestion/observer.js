import { EventEmitter } from 'node:events';

/**
 * In-process Observer (GoF) between the catch-up loop and the post-commit
 * listeners: Redis odds cache, Pub/Sub messages, Keeper jobs.
 *
 * The catch-up loop only knows this subject, never the listeners, so adding a
 * new reaction to ingested events does not touch the ingestion code.
 *
 * Unlike EventEmitter.emit, notify() awaits the listeners one at a time, in
 * subscription order, and isolates failures: if one listener fails (e.g. Redis
 * is down) the others still run, then the errors are rethrown together so the
 * catch-up loop logs them. Distribution to other processes (WebSocket
 * gateways) is NOT done here: it goes through Redis Pub/Sub.
 */
export class IngestionEvents extends EventEmitter {
  static COMMITTED = 'committed';

  /** Subscribes a listener to the ranges committed in PostgreSQL. */
  onCommitted(listener) {
    return this.on(IngestionEvents.COMMITTED, listener);
  }

  /**
   * Notifies every listener of a committed block range.
   * @param {object[]} applied  result of repo.ingestBlockRange
   * @param {{ fromBlock: number, toBlock: number }} range
   */
  async notify(applied, range) {
    const errors = [];
    for (const listener of this.listeners(IngestionEvents.COMMITTED)) {
      try {
        await listener(applied, range);
      } catch (err) {
        errors.push(err);
      }
    }
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, `${errors.length} post-commit listeners failed`);
  }
}
