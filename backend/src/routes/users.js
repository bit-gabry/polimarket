import { Router } from 'express';
import {
  findUserById,
  toPublicUser,
  getPortfolio,
  listMovements,
} from '../repositories/index.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Get authenticated user's profile and wallet portfolio
router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await findUserById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const portfolio = user.walletAddress ? await getPortfolio(user.walletAddress) : [];

    res.json({
      user: toPublicUser(user),
      portfolio,
    });
  } catch {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Stakes and claims of the paired wallet, newest first (profile "Movimenti")
router.get('/me/movements', requireAuth, async (req, res) => {
  try {
    const user = await findUserById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    res.json({ movements: user.walletAddress ? await listMovements(user.walletAddress) : [] });
  } catch {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
