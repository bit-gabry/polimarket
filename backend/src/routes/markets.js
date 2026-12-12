import { Router } from 'express';
import { ethers } from 'ethers';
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
import { requireAuth, requireRole } from '../middleware/auth.js';
import { allowedStrategies } from '../config/chain.js';
import { MARKET_CATEGORIES, DEFAULT_CATEGORY, isMarketCategory } from '../config/categories.js';

const router = Router();
const VALID_STATES = new Set(['OPEN', 'PENDING', 'RESOLVED', 'CANCELLED']);
const ETH_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const MAX_PAGE_SIZE = 100;
const MAX_ACTIVITY = 20; // stakes shown by the live ticker
const MAX_THRESHOLD = 10_000; // basis points: 10000 = 100%

/** Non-negative integer query parameter, or null if invalid. */
function intParam(value, fallback, max = Number.MAX_SAFE_INTEGER) {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : null;
}

/** ISO string or Unix seconds -> Date, or null if invalid. */
function toTimestamp(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? new Date(value * 1000) : null;
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

const text = (value) => (typeof value === 'string' ? value.trim() : '');

function computeMetadataHash({ title, description, targetThreshold }) {
  const canonical = JSON.stringify({
    title: title.trim(),
    description: description.trim(),
    target_threshold: Number(targetThreshold),
  });
  return ethers.keccak256(ethers.toUtf8Bytes(canonical));
}

// List deployed markets with optional state/search filters and pipelined Redis odds
router.get('/', async (req, res) => {
  const { state, search, category, limit, offset } = req.query;
  const states = state
    ? String(state)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

  if (states?.some((s) => !VALID_STATES.has(s))) {
    return res.status(400).json({ error: 'Invalid state filter' });
  }

  if (category !== undefined && !isMarketCategory(category)) {
    return res.status(400).json({ error: `category must be one of: ${MARKET_CATEGORIES.join(', ')}` });
  }

  const pageSize = intParam(limit, 20, MAX_PAGE_SIZE);
  const skip = intParam(offset, 0);
  if (pageSize === null || pageSize === 0 || skip === null) {
    return res.status(400).json({ error: `limit must be 1-${MAX_PAGE_SIZE} and offset a non-negative integer` });
  }

  try {
    const markets = await listMarkets({
      states,
      search: search ? String(search) : undefined,
      category,
      limit: pageSize,
      offset: skip,
    });

    const oddsMap = await readOddsMany(markets.map((m) => m.id));
    const enriched = markets.map((m) => {
      const odds = oddsMap.get(String(m.id));
      return odds
        ? {
            ...m,
            totalInFavor: odds.totalInFavor,
            totalAgainst: odds.totalAgainst,
            totalPool: odds.totalPool,
            participants: odds.participants,
            multiplierInFavor: odds.multiplierInFavor,
            multiplierAgainst: odds.multiplierAgainst,
          }
        : m;
    });

    res.json({ markets: enriched });
  } catch {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get single deployed market details with read-through Redis odds, attestations and stakes
// Latest stakes on the whole platform (live ticker), newest first
router.get('/activity', async (req, res) => {
  const limit = intParam(req.query.limit, MAX_ACTIVITY, MAX_ACTIVITY);
  if (limit === null || limit === 0) {
    return res.status(400).json({ error: `limit must be 1-${MAX_ACTIVITY}` });
  }
  try {
    res.json({ stakes: await listRecentStakes(limit) });
  } catch {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/:id', async (req, res) => {
  const marketId = Number(req.params.id);
  if (!Number.isInteger(marketId) || marketId <= 0) {
    return res.status(400).json({ error: 'Invalid market id' });
  }

  try {
    const market = await findMarketById(marketId);
    if (!market) return res.status(404).json({ error: 'Market not found' });

    const [odds, attestations, stakes] = await Promise.all([
      readOddsOrLoad(marketId, async () => {
        const updatedBlock = (await getCheckpoint('campus-markets')) ?? 0;
        return {
          totalInFavor: market.totalInFavor,
          totalAgainst: market.totalAgainst,
          participants: market.participants,
          updatedBlock,
        };
      }),
      listAttestations(marketId),
      listStakesByMarket(marketId),
    ]);

    res.json({
      market: odds
        ? {
            ...market,
            totalInFavor: odds.totalInFavor,
            totalAgainst: odds.totalAgainst,
            totalPool: odds.totalPool,
            participants: odds.participants,
            multiplierInFavor: odds.multiplierInFavor,
            multiplierAgainst: odds.multiplierAgainst,
          }
        : market,
      attestations,
      stakes,
    });
  } catch {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create off-chain proposal draft with Keccak-256 metadata_hash
router.post('/', requireAuth, requireRole('REPRESENTATIVE', 'ORACLE_ADMIN'), async (req, res) => {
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
  } = req.body ?? {};

  const timeline = [deadline, trial_start, trial_end, resolution_deadline].map(toTimestamp);
  if (!text(title) || !text(description) || target_threshold === undefined || !text(strategy_address)) {
    return res.status(400).json({ error: 'Missing required market fields' });
  }
  if (timeline.some((t) => t === null)) {
    return res.status(400).json({ error: 'deadline, trial_start, trial_end and resolution_deadline must be valid dates' });
  }
  if (text(title).length > 200) {
    return res.status(400).json({ error: 'title must be at most 200 characters' });
  }
  if (!isMarketCategory(category)) {
    return res.status(400).json({ error: `category must be one of: ${MARKET_CATEGORIES.join(', ')}` });
  }

  const strategy = text(strategy_address);
  if (!ETH_ADDRESS_RE.test(strategy)) {
    return res.status(400).json({ error: 'Invalid strategy_address' });
  }
  // createMarket() reverts for a strategy the factory has not allow-listed
  if (allowedStrategies.size > 0 && !allowedStrategies.has(strategy.toLowerCase())) {
    return res.status(400).json({ error: 'strategy_address is not an allow-listed payout strategy' });
  }

  const threshold = Number(target_threshold);
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > MAX_THRESHOLD) {
    return res.status(400).json({ error: `target_threshold must be an integer between 0 and ${MAX_THRESHOLD}` });
  }

  const [deadlineAt, trialStartAt, trialEndAt, resolutionAt] = timeline;
  if (deadlineAt.getTime() <= Date.now()) {
    return res.status(400).json({ error: 'deadline must be in the future' });
  }
  if (!(deadlineAt <= trialStartAt && trialStartAt < trialEndAt && trialEndAt < resolutionAt)) {
    return res.status(400).json({
      error: 'Timeline must satisfy: deadline <= trial_start < trial_end < resolution_deadline',
    });
  }

  const metadataHash = computeMetadataHash({ title, description, targetThreshold: threshold });

  try {
    const draft = await createDraft({
      creatorId: req.user.id,
      title: title.trim(),
      description: description.trim(),
      targetThreshold: threshold,
      category,
      metadataHash,
      strategyAddress: strategy,
      deadline: deadlineAt,
      trialStart: trialStartAt,
      trialEnd: trialEndAt,
      resolutionDeadline: resolutionAt,
    });

    res.status(201).json({ draft });
  } catch (err) {
    if (isUniqueViolation(err)) return res.status(409).json({ error: 'Duplicate proposal metadata_hash' });
    if (isCheckViolation(err)) {
      return res.status(400).json({
        error: 'Timeline must satisfy: deadline <= trial_start < trial_end < resolution_deadline',
      });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Discard a proposal whose on-chain publication failed: drafts are not kept.
// Only the creator can do it, and deleteDraft refuses a draft already deployed.
router.delete('/drafts/:id', requireAuth, requireRole('REPRESENTATIVE', 'ORACLE_ADMIN'), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid draft id' });
  try {
    const draft = await findDraftById(id);
    if (!draft || draft.creatorId !== req.user.id) return res.status(404).json({ error: 'Draft not found' });
    if (!(await deleteDraft(id))) return res.status(409).json({ error: 'The proposal is already published on-chain' });
    res.status(204).end();
  } catch {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;