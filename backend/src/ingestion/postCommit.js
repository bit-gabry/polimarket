/**
 * Post-commit pipeline: listeners of IngestionEvents, run only after the SQL
 * transaction of a block range has committed (see backend/db/REDIS.md).
 *
 * Redis is a rebuildable cache: every value written here is recomputed from
 * PostgreSQL, so writing it twice (e.g. after a replay) gives the same result.
 * Keys, odds and message envelopes come from the Redis layer (src/redis), the
 * same code the API gateway uses to read them.
 */
import { scheduleCreatedMarkets } from '../keeper/jobs.js';
import { INGESTION_STREAM } from '../config/constants.js';
import { toOutcome } from '../db/convert.js';
import { computeOdds, createMarketEvent, publishMarketEvent, rebuildOdds, writeOdds } from '../redis/index.js';

const STATE_BY_EVENT = Object.freeze({
  MarketCreated: 'OPEN',
  MarketClosed: 'PENDING',
  MarketResolved: 'RESOLVED',
  MarketCancelled: 'CANCELLED',
});

// Only events that changed the read model, with an indexed market.
const changed = (applied) => applied.filter((a) => a.applied && a.marketId !== null);

/** Validated market-events message for an applied event. */
const messageFor = (type, applied, data) =>
  createMarketEvent(type, { marketId: applied.marketId, ...applied.event }, data);

/**
 * Odds cache: after every range with new stakes (or new markets), recomputes
 * the totals of each touched market from PostgreSQL, writes the whole hash
 * with one HSET and publishes odds:updated.
 */
export function createOddsListener({ repo, redis }) {
  return async function updateOdds(applied) {
    const lastEvent = new Map(); // marketId -> last relevant applied event
    for (const a of changed(applied)) {
      if (a.name === 'StakePlaced' || a.name === 'MarketCreated') lastEvent.set(a.marketId, a);
    }
    for (const [marketId, last] of lastEvent) {
      const market = await repo.findMarketById(marketId);
      if (!market) continue;
      const odds = await writeOdds(marketId, computeOdds(market, last.event.blockNumber), redis);
      await publishMarketEvent(messageFor('odds:updated', last, odds), { redis });
    }
  };
}

/**
 * Data of the market-events message of an applied event, or null if the event
 * has no message (PayoutClaimed).
 * @param {(marketId: number) => number} attestationCount count after this attestation
 */
function messageData(a, attestationCount) {
  const args = a.event.args;
  if (a.name === 'StakePlaced') {
    return {
      type: 'stake:confirmed',
      data: { userAddress: args.user, outcome: toOutcome(args.position), amount: args.amount },
    };
  }
  if (a.name === 'AttestSubmitted') {
    return {
      type: 'oracle:attested',
      data: {
        oracleAddress: args.oracle,
        isAboveThreshold: Boolean(args.isAboveThreshold),
        attestationCount: attestationCount(a.marketId),
      },
    };
  }
  if (a.name === 'CancelVoteSubmitted') {
    return {
      type: 'oracle:cancelVoted',
      data: {
        oracleAddress: args.oracle,
        cancelVoteCount: Number(args.voteCount),
      },
    };
  }
  const state = STATE_BY_EVENT[a.name];
  if (!state) return null;
  const data = { state };
  if (a.name === 'MarketResolved') data.winningOutcome = toOutcome(args.winningOutcome);
  if (a.name === 'MarketCancelled') data.cancelReason = args.reason;
  return { type: 'market:stateChanged', data };
}

/**
 * Pub/Sub: one message per ingested event, in chain order
 * (stake:confirmed, oracle:attested, oracle:cancelVoted, market:stateChanged).
 */
export function createPubSubListener({ repo, redis }) {
  return async function publishEvents(applied) {
    const events = changed(applied);

    // attestationCount after each attestation: final count minus the ones
    // still to come in this range
    const attestsLeft = new Map();
    for (const a of events) {
      if (a.name === 'AttestSubmitted') attestsLeft.set(a.marketId, (attestsLeft.get(a.marketId) ?? 0) + 1);
    }
    const finalCount = new Map();
    for (const marketId of attestsLeft.keys()) {
      finalCount.set(marketId, (await repo.findMarketById(marketId))?.attestationCount ?? 0);
    }
    const nextAttestationCount = (marketId) => {
      const left = attestsLeft.get(marketId);
      attestsLeft.set(marketId, left - 1);
      return finalCount.get(marketId) - left + 1;
    };

    for (const a of events) {
      const message = messageData(a, nextAttestationCount);
      if (message) await publishMarketEvent(messageFor(message.type, a, message.data), { redis });
    }
  };
}

/** Keeper jobs for the markets created in the range. */
export function createKeeperListener({ queue }) {
  return (applied) => scheduleCreatedMarkets(queue, applied);
}

/**
 * Startup rebuild of market:{id}:odds for every indexed market, from the
 * market_pool_totals view. updatedBlock is set to the current checkpoint.
 * @returns {Promise<number>} number of hashes written
 */
export async function rebuildOddsCache({ repo, redis, stream = INGESTION_STREAM }) {
  const checkpoint = (await repo.getCheckpoint(stream)) ?? 0;
  return rebuildOdds(await repo.listPoolTotals(), checkpoint, redis);
}
