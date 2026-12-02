// Odds cache `market:{id}:odds` (see backend/db/REDIS.md).
// Single writer: the ingestion engine. The API only reads it and, on a miss,
// writes it back from PostgreSQL without overwriting a newer value.
import { getRedis } from './client.js';
import { oddsKey, toMarketId } from './keys.js';

/**
 * @typedef {object} MarketOdds
 * @property {string} totalInFavor       Wei staked on IN_FAVOR, decimal string
 * @property {string} totalAgainst       Wei staked on AGAINST, decimal string
 * @property {string} totalPool          totalInFavor + totalAgainst, decimal string
 * @property {number} participants       distinct staker addresses
 * @property {string} multiplierInFavor  payout per 1 Wei staked on IN_FAVOR, scaled by 1e18 ("0" if the side is empty)
 * @property {string} multiplierAgainst  same for AGAINST
 * @property {number} updatedBlock       block of the last ingested stake
 *
 * @typedef {object} PoolTotals          a row of the market_pool_totals view (repo.listPoolTotals)
 * @property {string | bigint} totalInFavor
 * @property {string | bigint} totalAgainst
 * @property {number} participants
 */

export const ODDS_FIELDS = Object.freeze([
  'totalInFavor',
  'totalAgainst',
  'totalPool',
  'participants',
  'multiplierInFavor',
  'multiplierAgainst',
  'updatedBlock',
]);

const WEI_FIELDS = ['totalInFavor', 'totalAgainst', 'totalPool', 'multiplierInFavor', 'multiplierAgainst'];
const SCALE = 10n ** 18n;

function toUint(value, field) {
  const text = String(value);
  if (!/^\d+$/.test(text)) throw new TypeError(`Invalid ${field}: ${value}`);
  return BigInt(text);
}

function toCount(value, field) {
  const n = Number(toUint(value, field));
  if (!Number.isSafeInteger(n)) throw new RangeError(`${field} too large: ${value}`);
  return n;
}

/**
 * Payout per 1 Wei staked on a side, scaled by 1e18: totalPool * 1e18 / side,
 * rounded down like ParimutuelStrategy.payout (same as shared/payout.js
 * payoutMultiplier). 0n if nobody staked on that side.
 */
export function payoutMultiplier(sidePool, totalPool) {
  const side = BigInt(sidePool);
  return side === 0n ? 0n : (BigInt(totalPool) * SCALE) / side;
}

/**
 * Odds of a market from its pool totals.
 * @param {PoolTotals} totals
 * @param {number} updatedBlock
 * @returns {MarketOdds}
 */
export function computeOdds({ totalInFavor, totalAgainst, participants }, updatedBlock) {
  const inFavor = toUint(totalInFavor, 'totalInFavor');
  const against = toUint(totalAgainst, 'totalAgainst');
  const pool = inFavor + against;
  return {
    totalInFavor: inFavor.toString(),
    totalAgainst: against.toString(),
    totalPool: pool.toString(),
    participants: toCount(participants, 'participants'),
    multiplierInFavor: payoutMultiplier(inFavor, pool).toString(),
    multiplierAgainst: payoutMultiplier(against, pool).toString(),
    updatedBlock: toCount(updatedBlock, 'updatedBlock'),
  };
}

/**
 * Validates a complete odds object (strings or numbers, e.g. a Redis hash or
 * the data of an odds:updated message) and returns it typed.
 * @returns {MarketOdds}
 */
export function normalizeOdds(raw) {
  if (!raw || typeof raw !== 'object') throw new TypeError('Odds must be an object');
  const missing = ODDS_FIELDS.filter((f) => raw[f] === undefined || raw[f] === null);
  if (missing.length) throw new TypeError(`Missing odds fields: ${missing.join(', ')}`);
  const odds = {};
  for (const f of WEI_FIELDS) odds[f] = toUint(raw[f], f).toString();
  odds.participants = toCount(raw.participants, 'participants');
  odds.updatedBlock = toCount(raw.updatedBlock, 'updatedBlock');
  if (BigInt(odds.totalInFavor) + BigInt(odds.totalAgainst) !== BigInt(odds.totalPool)) {
    throw new RangeError('totalPool must equal totalInFavor + totalAgainst');
  }
  return odds;
}

/** Flat [field, value, ...] list of strings for HSET. */
const toHashArgs = (odds) => ODDS_FIELDS.flatMap((f) => [f, String(odds[f])]);

/** A hash without every field (e.g. written by hand) counts as a miss. */
function fromHash(hash) {
  if (!hash || Object.keys(hash).length === 0) return null;
  try {
    return normalizeOdds(hash);
  } catch {
    return null;
  }
}

/**
 * Writes the whole hash with one HSET (ingestion engine, after the SQL commit).
 * @param {number | string} marketId
 * @param {MarketOdds} odds e.g. the result of computeOdds
 * @returns {Promise<MarketOdds>} the stored odds
 */
export async function writeOdds(marketId, odds, redis = getRedis()) {
  const value = normalizeOdds(odds);
  await redis.hset(oddsKey(marketId), ...toHashArgs(value));
  return value;
}

/**
 * @param {number | string} marketId
 * @returns {Promise<MarketOdds | null>} null on a cache miss
 */
export async function readOdds(marketId, redis = getRedis()) {
  return fromHash(await redis.hgetall(oddsKey(marketId)));
}

/**
 * Odds of several markets with one round trip (GET /markets).
 * @param {(number | string)[]} marketIds
 * @returns {Promise<Map<string, MarketOdds | null>>} keyed by market id as string
 */
export async function readOddsMany(marketIds, redis = getRedis()) {
  const ids = marketIds.map(toMarketId);
  const result = new Map();
  if (ids.length === 0) return result;
  const pipeline = redis.pipeline();
  for (const id of ids) pipeline.hgetall(oddsKey(id));
  const replies = await pipeline.exec();
  replies.forEach(([err, hash], i) => {
    if (err) throw err;
    result.set(ids[i], fromHash(hash));
  });
  return result;
}

// HSET only if the key does not exist yet, atomically: a write-back from the
// API never overwrites a value written meanwhile by the ingestion engine.
const HSET_IF_MISSING = `
if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
redis.call('HSET', KEYS[1], unpack(ARGV))
return 1`;

/**
 * Read-through for the API: on a miss, loads the totals from PostgreSQL,
 * writes the hash back (only if still missing) and returns the odds.
 *
 * @param {number | string} marketId
 * @param {(marketId: string) => Promise<(PoolTotals & { updatedBlock?: number }) | null>} loadTotals
 *   e.g. totals of repo.findMarketById, with updatedBlock = the sync checkpoint (default 0)
 * @returns {Promise<MarketOdds | null>} null if the market does not exist
 */
export async function readOddsOrLoad(marketId, loadTotals, redis = getRedis()) {
  const cached = await readOdds(marketId, redis);
  if (cached) return cached;
  const totals = await loadTotals(toMarketId(marketId));
  if (!totals) return null;
  const odds = computeOdds(totals, totals.updatedBlock ?? 0);
  const written = await redis.eval(HSET_IF_MISSING, 1, oddsKey(marketId), ...toHashArgs(odds));
  // someone else wrote it first: theirs is at least as recent
  return written === 1 ? odds : ((await readOdds(marketId, redis)) ?? odds);
}

/**
 * Startup rebuild of the cache from repo.listPoolTotals(), in one pipeline.
 * @param {(PoolTotals & { marketId: number | string })[]} totalsList
 * @param {number} updatedBlock the sync checkpoint
 * @returns {Promise<number>} number of hashes written
 */
export async function rebuildOdds(totalsList, updatedBlock, redis = getRedis()) {
  if (totalsList.length === 0) return 0;
  const pipeline = redis.pipeline();
  for (const totals of totalsList) {
    pipeline.hset(oddsKey(totals.marketId), ...toHashArgs(computeOdds(totals, updatedBlock)));
  }
  for (const [err] of await pipeline.exec()) if (err) throw err;
  return totalsList.length;
}
