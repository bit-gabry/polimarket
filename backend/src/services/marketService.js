// Markets: catalogue and detail with the live odds of the Redis cache, the
// platform-wide stake feed, and the off-chain proposals (drafts) that a
// representative deploys with MarketFactory.createMarket.
import {
  listMarkets,
  findMarketById,
  listAttestations,
  listStakesByMarket,
  listRecentStakes,
  createDraft,
  deleteDraft,
  findDraftById,
  getCheckpoint,
  isUniqueViolation,
  isCheckViolation,
} from '../repositories/index.js';
import { readOddsMany, readOddsOrLoad } from '../redis/index.js';
import { allowedStrategies } from '../config/chain.js';
import { INGESTION_STREAM } from '../config/constants.js';
import { MAX_THRESHOLD_BPS } from '../domain/market.js';
import { DEFAULT_CATEGORY } from '../domain/categories.js';
import { proposalMetadataHash } from '../domain/proposal.js';
import { isEthAddress, parseCategory, parseTimestamp, trimmedText } from '../http/params.js';
import { badRequest, conflict, notFound } from '../http/errors.js';

const TIMELINE_ERROR = 'Timeline must satisfy: deadline <= trial_start < trial_end < resolution_deadline';

/** Odds fields of the cache that replace the PostgreSQL totals of a market. */
const LIVE_ODDS_FIELDS = Object.freeze([
  'totalInFavor',
  'totalAgainst',
  'totalPool',
  'participants',
  'multiplierInFavor',
  'multiplierAgainst',
]);

/** The market with the live odds of the cache, or unchanged on a cache miss. */
function withOdds(market, odds) {
  if (!odds) return market;
  const merged = { ...market };
  for (const field of LIVE_ODDS_FIELDS) merged[field] = odds[field];
  return merged;
}

/**
 * Catalogue page (GET /markets), newest deadline first, with the odds of all
 * the returned markets read in one Redis round trip.
 * @param {{ states?: string[], search?: string, category?: string, limit: number, offset: number }} filters
 */
export async function listMarketsWithOdds({ states, search, category, limit, offset }) {
  const markets = await listMarkets({ states, search, category, limit, offset });
  const oddsById = await readOddsMany(markets.map((m) => m.id));
  return markets.map((m) => withOdds(m, oddsById.get(String(m.id))));
}

/**
 * Market detail (GET /markets/:id): read-through odds, attestations and stakes.
 * @returns {Promise<{ market: object, attestations: object[], stakes: object[] }>}
 */
export async function getMarketDetail(marketId) {
  const market = await findMarketById(marketId);
  if (!market) throw notFound('Market not found');

  const [odds, attestations, stakes] = await Promise.all([
    readOddsOrLoad(marketId, async () => ({
      totalInFavor: market.totalInFavor,
      totalAgainst: market.totalAgainst,
      participants: market.participants,
      updatedBlock: (await getCheckpoint(INGESTION_STREAM)) ?? 0,
    })),
    listAttestations(marketId),
    listStakesByMarket(marketId),
  ]);
  return { market: withOdds(market, odds), attestations, stakes };
}

/** Latest stakes on the whole platform, newest first (live ticker). */
export function listActivity(limit) {
  return listRecentStakes(limit);
}

/**
 * Validates a proposal (POST /markets body) with the same rules as
 * MarketFactory.createMarket, so a stored draft can always be deployed.
 * @returns {object} the createDraft fields, without creatorId
 */
function validateProposal(body) {
  const {
    title,
    description,
    target_threshold,
    category = DEFAULT_CATEGORY,
    strategy_address,
    deadline,
    trial_start,
    trial_end,
    resolution_deadline,
  } = body;

  const timeline = [deadline, trial_start, trial_end, resolution_deadline].map(parseTimestamp);
  if (!trimmedText(title) || !trimmedText(description) || target_threshold === undefined || !trimmedText(strategy_address)) {
    throw badRequest('Missing required market fields');
  }
  if (timeline.some((t) => t === null)) {
    throw badRequest('deadline, trial_start, trial_end and resolution_deadline must be valid dates');
  }
  if (trimmedText(title).length > 200) throw badRequest('title must be at most 200 characters');
  parseCategory(category);

  const strategy = trimmedText(strategy_address);
  if (!isEthAddress(strategy)) throw badRequest('Invalid strategy_address');
  // createMarket() reverts for a strategy the factory has not allow-listed
  if (allowedStrategies.size > 0 && !allowedStrategies.has(strategy.toLowerCase())) {
    throw badRequest('strategy_address is not an allow-listed payout strategy');
  }

  const threshold = Number(target_threshold);
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > MAX_THRESHOLD_BPS) {
    throw badRequest(`target_threshold must be an integer between 0 and ${MAX_THRESHOLD_BPS}`);
  }

  const [deadlineAt, trialStartAt, trialEndAt, resolutionAt] = timeline;
  if (deadlineAt.getTime() <= Date.now()) throw badRequest('deadline must be in the future');
  if (!(deadlineAt <= trialStartAt && trialStartAt < trialEndAt && trialEndAt < resolutionAt)) {
    throw badRequest(TIMELINE_ERROR);
  }

  return {
    title: title.trim(),
    description: description.trim(),
    targetThreshold: threshold,
    category,
    metadataHash: proposalMetadataHash({ title, description, targetThreshold: threshold }),
    strategyAddress: strategy,
    deadline: deadlineAt,
    trialStart: trialStartAt,
    trialEnd: trialEndAt,
    resolutionDeadline: resolutionAt,
  };
}

/**
 * Stores an off-chain proposal with its Keccak-256 metadata hash.
 * @returns {Promise<object>} the draft
 */
export async function createProposal(creatorId, body) {
  const fields = validateProposal(body);
  try {
    return await createDraft({ creatorId, ...fields });
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict('Duplicate proposal metadata_hash');
    if (isCheckViolation(err)) throw badRequest(TIMELINE_ERROR);
    throw err;
  }
}

/**
 * Discards a proposal whose on-chain publication failed: drafts are not kept.
 * Only the creator can do it, and a draft already deployed is refused.
 */
export async function discardProposal(userId, draftId) {
  const draft = await findDraftById(draftId);
  if (!draft || draft.creatorId !== userId) throw notFound('Draft not found');
  if (!(await deleteDraft(draftId))) throw conflict('The proposal is already published on-chain');
}
