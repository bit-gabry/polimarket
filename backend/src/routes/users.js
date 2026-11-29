import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Get authenticated user's profile, portfolio (stakes/claims), and created markets
router.get('/me', requireAuth, async (req, res) => {
  try {
    const userRes = await pool.query(
      `SELECT id, first_name, last_name, student_id, email, role, wallet_address, created_at
       FROM users
       WHERE id = $1`,
      [req.user.id]
    );

    const user = userRes.rows[0];
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const createdMarketsPromise = pool.query(
      `SELECT m.id, m.title, m.current_state, m.winning_outcome, m.deadline, m.created_at,
              t.total_in_favor, t.total_against, t.total_pool, t.participants
       FROM markets m
       JOIN market_pool_totals t ON t.market_id = m.id
       WHERE m.creator_id = $1
       ORDER BY m.created_at DESC`,
      [user.id]
    );

    const stakesPromise = user.wallet_address
      ? pool.query(
          `SELECT s.id, s.market_id, m.title AS market_title, m.current_state AS market_state,
                  m.winning_outcome, s.outcome, s.amount_staked, s.tx_hash, s.block_time
           FROM stakes s
           JOIN markets m ON m.id = s.market_id
           WHERE s.user_address = $1
           ORDER BY s.block_time DESC`,
          [user.wallet_address]
        )
      : Promise.resolve({ rows: [] });

    const claimsPromise = user.wallet_address
      ? pool.query(
          `SELECT c.id, c.market_id, m.title AS market_title,
                  c.amount_claimed, c.tx_hash, c.block_time
           FROM claims c
           JOIN markets m ON m.id = c.market_id
           WHERE c.user_address = $1
           ORDER BY c.block_time DESC`,
          [user.wallet_address]
        )
      : Promise.resolve({ rows: [] });

    const [createdMarketsRes, stakesRes, claimsRes] = await Promise.all([
      createdMarketsPromise,
      stakesPromise,
      claimsPromise,
    ]);

    res.json({
      user,
      portfolio: {
        stakes: stakesRes.rows,
        claims: claimsRes.rows,
      },
      created_markets: createdMarketsRes.rows,
    });
  } catch {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;