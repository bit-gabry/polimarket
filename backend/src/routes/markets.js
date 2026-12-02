import { Router } from 'express';
import { ethers } from 'ethers';
import {
  listMarkets,
  findMarketById,
  listAttestations,
  listStakesByMarket,
  createDraft,
  getCheckpoint,
  isUniqueViolation,
  isCheckViolation,
} from '../repositories/index.js';
import { readOddsMany, readOddsOrLoad } from '../redis/index.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
const VALID_STATES = new Set(['OPEN', 'PENDING', 'RESOLVED', 'CANCELLED']);
const ETH_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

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
  const { state, search, limit, offset } = req.query;
  const states = state
    ? String(state)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

  if (states?.some((s) => !VALID_STATES.has(s))) {
    return res.status(400).json({ error: 'Invalid state filter' });
  }

  try {
    const markets = await listMarkets({
      states,
      search: search ? String(search) : undefined,
      limit: limit ? Number(limit) : 20,
      offset: offset ? Number(offset) : 0,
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
    strategy_address,
    deadline,
    trial_start,
    trial_end,
    resolution_deadline,
  } = req.body;

  if (
    !title ||
    !description ||
    target_threshold === undefined ||
    !strategy_address ||
    !deadline ||
    !trial_start ||
    !trial_end ||
    !resolution_deadline
  ) {
    return res.status(400).json({ error: 'Missing required market fields' });
  }

  if (!ETH_ADDRESS_RE.test(strategy_address.trim())) {
    return res.status(400).json({ error: 'Invalid strategy_address' });
  }

  const threshold = Number(target_threshold);
  if (!Number.isInteger(threshold) || threshold < 0) {
    return res.status(400).json({ error: 'target_threshold must be a non-negative integer' });
  }

  const metadataHash = computeMetadataHash({ title, description, targetThreshold: threshold });

  try {
    const draft = await createDraft({
      creatorId: req.user.id,
      title: title.trim(),
      description: description.trim(),
      targetThreshold: threshold,
      metadataHash,
      strategyAddress: strategy_address.trim(),
      deadline,
      trialStart: trial_start,
      trialEnd: trial_end,
      resolutionDeadline: resolution_deadline,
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

export default router;