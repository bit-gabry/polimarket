import { Router } from 'express';
import { ethers } from 'ethers';
import { pool } from '../config/db.js';
import { redis } from '../config/redis.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
const VALID_STATES = new Set(['DRAFT', 'OPEN', 'PENDING', 'RESOLVED', 'CANCELLED']);
const ETH_ADDRESS_RE = /^0x[0-9a-f]{40}$/;

function computeMetadataHash({ title, description, target_threshold }) {
  const canonical = JSON.stringify({
    title: title.trim(),
    description: description.trim(),
    target_threshold: Number(target_threshold),
  });
  return ethers.keccak256(ethers.toUtf8Bytes(canonical));
}

// List markets with optional state filter and Redis-cached pool totals
router.get('/', async (req, res) => {
  const { state } = req.query;
  if (state && !VALID_STATES.has(state)) {
    return res.status(400).json({ error: 'Invalid state filter' });
  }

  try {
    const params = [];
    let whereClause = '';
    if (state) {
      params.push(state);
      whereClause = 'WHERE m.current_state = $1';
    }

    const { rows } = await pool.query(
      `SELECT m.*,
              t.total_in_favor,
              t.total_against,
              t.total_pool,
              t.participants
       FROM markets m
       JOIN market_pool_totals t ON t.market_id = m.id
       ${whereClause}
       ORDER BY m.created_at DESC`,
      params
    );

    const markets = await Promise.all(
      rows.map(async (row) => {
        const cached = await redis.hGetAll(`market:odds:${row.id}`).catch(() => ({}));
        if (cached && cached.total_pool !== undefined) {
          return {
            ...row,
            total_in_favor: cached.total_in_favor,
            total_against: cached.total_against,
            total_pool: cached.total_pool,
            participants: Number(cached.participants ?? row.participants),
          };
        }
        return row;
      })
    );

    res.json({ markets });
  } catch {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get single market details, oracle committee, attestations, and recent stakes
router.get('/:id', async (req, res) => {
  const marketId = Number(req.params.id);
  if (!Number.isInteger(marketId) || marketId <= 0) {
    return res.status(400).json({ error: 'Invalid market id' });
  }

  try {
    const [marketRes, oraclesRes, logsRes, stakesRes] = await Promise.all([
      pool.query(
        `SELECT m.*, t.total_in_favor, t.total_against, t.total_pool, t.participants
         FROM markets m
         JOIN market_pool_totals t ON t.market_id = m.id
         WHERE m.id = $1`,
        [marketId]
      ),
      pool.query(
        `SELECT position, oracle_address
         FROM market_oracles WHERE market_id = $1 ORDER BY position ASC`,
        [marketId]
      ),
      pool.query(
        `SELECT oracle_address, is_above_threshold, tx_hash, block_number, block_time
         FROM oracle_logs WHERE market_id = $1 ORDER BY block_time ASC`,
        [marketId]
      ),
      pool.query(
        `SELECT id, user_address, outcome, amount_staked, tx_hash, block_time
         FROM stakes WHERE market_id = $1 ORDER BY block_time DESC LIMIT 50`,
        [marketId]
      ),
    ]);

    if (!marketRes.rows[0]) return res.status(404).json({ error: 'Market not found' });

    res.json({
      market: marketRes.rows[0],
      oracles: oraclesRes.rows,
      attestations: logsRes.rows,
      stakes: stakesRes.rows,
    });
  } catch {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create off-chain DRAFT market with Keccak-256 metadata_hash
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

  const normalizedStrategy = strategy_address.trim().toLowerCase();
  if (!ETH_ADDRESS_RE.test(normalizedStrategy)) {
    return res.status(400).json({ error: 'Invalid strategy_address' });
  }

  const threshold = Number(target_threshold);
  if (!Number.isInteger(threshold) || threshold < 0) {
    return res.status(400).json({ error: 'target_threshold must be a non-negative integer' });
  }

  const dDeadline = new Date(deadline);
  const dTrialStart = new Date(trial_start);
  const dTrialEnd = new Date(trial_end);
  const dResolution = new Date(resolution_deadline);
  if (
    [dDeadline, dTrialStart, dTrialEnd, dResolution].some((d) => Number.isNaN(d.getTime())) ||
    !(dDeadline <= dTrialStart && dTrialStart < dTrialEnd && dTrialEnd < dResolution)
  ) {
    return res.status(400).json({
      error: 'Timeline must satisfy: deadline <= trial_start < trial_end < resolution_deadline',
    });
  }

  const metadataHash = computeMetadataHash({ title, description, target_threshold: threshold });

  try {
    const { rows } = await pool.query(
      `INSERT INTO markets (
         creator_id, title, description, target_threshold, metadata_hash,
         strategy_address, deadline, trial_start, trial_end, resolution_deadline
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        req.user.id,
        title.trim(),
        description.trim(),
        threshold,
        metadataHash,
        normalizedStrategy,
        dDeadline.toISOString(),
        dTrialStart.toISOString(),
        dTrialEnd.toISOString(),
        dResolution.toISOString(),
      ]
    );

    res.status(201).json({ market: rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Duplicate market metadata_hash' });
    if (err.code === '23514') return res.status(400).json({ error: 'Market constraint violation' });
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;