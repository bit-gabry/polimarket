/**
 * Post-commit pipeline: listeners of IngestionEvents, run only after the SQL
 * transaction of a block range has committed (see backend/db/REDIS.md).
 *
 * Redis is a rebuildable cache: every value written here is recomputed from
 * PostgreSQL, so writing it twice (e.g. after a replay) gives the same result.
 */
import { scheduleCreatedMarkets } from '../keeper/jobs.js';

export const ODDS_KEY = (marketId) => `market:${marketId}:odds`;
export const EVENTS_CHANNEL = 'market-events';

const WEI = 10n ** 18n;

/**
 * Fields of market:{id}:odds. Multipliers are the payout per 1 Wei staked,
 * scaled by 1e18, with the same integer arithmetic as ParimutuelStrategy:
 * totalPool * 1e18 / totalSide, "0" if the side is empty.
 * @param {{ totalInFavor: string, totalAgainst: string, participants: number }} totals
 * @param {number} updatedBlock
 */
export function computeOdds(totals, updatedBlock) {
  const inFavor = BigInt(totals.totalInFavor);
  const against = BigInt(totals.totalAgainst);
  const pool = inFavor + against;
  const multiplier = (side) => (side === 0n ? 0n : (pool * WEI) / side);
  return {
    totalInFavor: inFavor.toString(),
    totalAgainst: against.toString(),
    totalPool: pool.toString(),
    participants: String(totals.participants),
    multiplierInFavor: multiplier(inFavor).toString(),
    multiplierAgainst: multiplier(against).toString(),
    updatedBlock: String(updatedBlock),
  };
}

/** JSON envelope of every market-events message. */
export function envelope(type, applied, data) {
  return {
    type,
    marketId: String(applied.marketId),
    blockNumber: applied.event.blockNumber,
    txHash: applied.event.txHash,
    data,
  };
}

const OUTCOMES = ['IN_FAVOR', 'AGAINST'];
const outcomeName = (value) => (OUTCOMES.includes(value) ? value : OUTCOMES[Number(value)]);

const STATE_BY_EVENT = {
  MarketCreated: 'OPEN',
  MarketClosed: 'PENDING',
  MarketResolved: 'RESOLVED',
  MarketCancelled: 'CANCELLED',
};

// Only events that changed the read model, with an indexed market.
const changed = (applied) => applied.filter((a) => a.applied && a.marketId !== null);

/**
 * Odds cache: after every range with new stakes (or new markets), recomputes
 * the totals of each touched market from PostgreSQL, writes the whole hash
 * with one HSET and publishes odds:updated.
 */
export function createOddsListener({ repo, redis }) {
  return async function updateOdds(applied) {
    const lastBlock = new Map(); // marketId -> last relevant applied event
    for (const a of changed(applied)) {
      if (a.name === 'StakePlaced' || a.name === 'MarketCreated') lastBlock.set(a.marketId, a);
    }
    for (const [marketId, last] of lastBlock) {
      const market = await repo.findMarketById(marketId);
      if (!market) continue;
      const odds = computeOdds(market, last.event.blockNumber);
      await redis.hset(ODDS_KEY(marketId), odds);
      await redis.publish(EVENTS_CHANNEL, JSON.stringify(envelope('odds:updated', last, odds)));
    }
  };
}

/**
 * Pub/Sub: one message per ingested event, in chain order
 * (stake:confirmed, oracle:attested, market:stateChanged).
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

    for (const a of events) {
      const args = a.event.args;
      let message = null;
      if (a.name === 'StakePlaced') {
        message = envelope('stake:confirmed', a, {
          userAddress: args.user.toLowerCase(),
          outcome: outcomeName(args.position),
          amount: BigInt(args.amount).toString(),
        });
      } else if (a.name === 'AttestSubmitted') {
        const left = attestsLeft.get(a.marketId);
        attestsLeft.set(a.marketId, left - 1);
        message = envelope('oracle:attested', a, {
          oracleAddress: args.oracle.toLowerCase(),
          isAboveThreshold: Boolean(args.isAboveThreshold),
          attestationCount: finalCount.get(a.marketId) - left + 1,
        });
      } else if (STATE_BY_EVENT[a.name]) {
        const data = { state: STATE_BY_EVENT[a.name] };
        if (a.name === 'MarketResolved') data.winningOutcome = outcomeName(args.winningOutcome);
        if (a.name === 'MarketCancelled') data.cancelReason = args.reason;
        message = envelope('market:stateChanged', a, data);
      }
      if (message) await redis.publish(EVENTS_CHANNEL, JSON.stringify(message));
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
export async function rebuildOddsCache({ repo, redis, stream = 'campus-markets' }) {
  const checkpoint = (await repo.getCheckpoint(stream)) ?? 0;
  const totals = await repo.listPoolTotals();
  for (const t of totals) {
    await redis.hset(ODDS_KEY(t.marketId), computeOdds(t, checkpoint));
  }
  return totals.length;
}
