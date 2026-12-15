// /markets: catalogue, live stake feed, market detail and off-chain proposals.
import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { idParam, intParam, parseCategory, parseStateFilter } from '../http/params.js';
import { badRequest } from '../http/errors.js';
import * as markets from '../services/marketService.js';

const router = Router();
const MAX_PAGE_SIZE = 100;
const MAX_ACTIVITY = 20; // stakes shown by the live ticker
const canPropose = [requireAuth, requireRole('REPRESENTATIVE', 'ORACLE_ADMIN')];

// List deployed markets with optional state/category/search filters and live odds
router.get('/', async (req, res) => {
  const { state, search, category, limit, offset } = req.query;
  const states = parseStateFilter(state);
  if (category !== undefined) parseCategory(category);

  const pageSize = intParam(limit, 20, MAX_PAGE_SIZE);
  const skip = intParam(offset, 0);
  if (pageSize === null || pageSize === 0 || skip === null) {
    throw badRequest(`limit must be 1-${MAX_PAGE_SIZE} and offset a non-negative integer`);
  }

  res.json({
    markets: await markets.listMarketsWithOdds({
      states,
      search: search ? String(search) : undefined,
      category,
      limit: pageSize,
      offset: skip,
    }),
  });
});

// Latest stakes on the whole platform (live ticker), newest first
router.get('/activity', async (req, res) => {
  const limit = intParam(req.query.limit, MAX_ACTIVITY, MAX_ACTIVITY);
  if (limit === null || limit === 0) throw badRequest(`limit must be 1-${MAX_ACTIVITY}`);
  res.json({ stakes: await markets.listActivity(limit) });
});

// Single deployed market with read-through odds, attestations and stakes
router.get('/:id', async (req, res) => {
  const marketId = idParam(req.params.id);
  if (marketId === null) throw badRequest('Invalid market id');
  res.json(await markets.getMarketDetail(marketId));
});

// Create an off-chain proposal draft with its Keccak-256 metadata_hash
router.post('/', ...canPropose, async (req, res) => {
  res.status(201).json({ draft: await markets.createProposal(req.user.id, req.body ?? {}) });
});

// Discard a proposal whose on-chain publication failed (creator only, not yet deployed)
router.delete('/drafts/:id', ...canPropose, async (req, res) => {
  const draftId = idParam(req.params.id);
  if (draftId === null) throw badRequest('Invalid draft id');
  await markets.discardProposal(req.user.id, draftId);
  res.status(204).end();
});

export default router;
