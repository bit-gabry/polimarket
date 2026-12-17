import { withTransaction } from '../db/pool.js';
import { cancelMarket, closeMarket, createMarketFromEvent, resolveMarket } from './marketRepository.js';
import { insertAttestation, insertCancelVote, insertClaim, insertStake } from './eventRepository.js';
import { saveCheckpoint } from './syncRepository.js';

/**
 * A decoded contract log, as produced by the blockchain Adapter.
 * `args` is a plain object with the event arguments by name: with Ethers.js v6
 * use `parsedLog.args.toObject()` (spreading the Result object loses the names).
 * @typedef {object} ChainEvent
 * @property {'MarketCreated'|'StakePlaced'|'MarketClosed'|'AttestSubmitted'|'CancelVoteSubmitted'|'MarketResolved'|'MarketCancelled'|'PayoutClaimed'} name
 * @property {string} contractAddress   emitting contract (factory or market)
 * @property {string} txHash
 * @property {number} logIndex
 * @property {number} blockNumber
 * @property {bigint|number|Date} blockTime
 * @property {Record<string, unknown>} args
 */

/**
 * Change produced by an event, used after the commit to update Redis and
 * publish on market-events. `applied` is false for replayed or ignored logs.
 * @typedef {{ name: ChainEvent['name'], marketId: number | null, applied: boolean, event: ChainEvent }} AppliedEvent
 */

const HANDLERS = {
  async MarketCreated(e, db) {
    const { status, marketId } = await createMarketFromEvent(
      { ...e.args, txHash: e.txHash, blockNumber: e.blockNumber },
      db,
    );
    return { marketId, applied: status === 'created' };
  },
  async StakePlaced(e, db) {
    const marketId = await insertStake({ ...e, ...e.args }, db);
    return { marketId, applied: marketId !== null };
  },
  async MarketClosed(e, db) {
    const marketId = await closeMarket(e.contractAddress, db);
    return { marketId, applied: marketId !== null };
  },
  async AttestSubmitted(e, db) {
    const marketId = await insertAttestation({ ...e, ...e.args }, db);
    return { marketId, applied: marketId !== null };
  },
  async CancelVoteSubmitted(e, db) {
    const marketId = await insertCancelVote({ ...e, ...e.args }, db);
    return { marketId, applied: marketId !== null };
  },
  async MarketResolved(e, db) {
    const marketId = await resolveMarket(e.contractAddress, e.args.winningOutcome, db);
    return { marketId, applied: marketId !== null };
  },
  async MarketCancelled(e, db) {
    const marketId = await cancelMarket(e.contractAddress, e.args.reason, db);
    return { marketId, applied: marketId !== null };
  },
  async PayoutClaimed(e, db) {
    const marketId = await insertClaim({ ...e, ...e.args }, db);
    return { marketId, applied: marketId !== null };
  },
};

/**
 * Applies the events of a finalized block range and advances the checkpoint
 * in ONE transaction: either everything is stored or nothing is, so a crash
 * can never skip or half-apply a range. Events are applied in chain order.
 * Replaying a range already stored is harmless (all writes are idempotent).
 *
 * @param {{ stream: string, toBlock: number, events: ChainEvent[] }} batch
 * @returns {Promise<AppliedEvent[]>} to drive the post-commit pipeline (Redis, Pub/Sub, Keeper jobs)
 */
export async function ingestBlockRange({ stream, toBlock, events }) {
  const ordered = [...events].sort((a, b) => a.blockNumber - b.blockNumber || a.logIndex - b.logIndex);
  return withTransaction(async (client) => {
    const applied = [];
    for (const event of ordered) {
      const handler = HANDLERS[event.name];
      if (!handler) throw new Error(`Unsupported event: ${event.name}`);
      const result = await handler(event, client);
      applied.push({ name: event.name, ...result, event });
    }
    await saveCheckpoint(stream, toBlock, client);
    return applied;
  });
}
