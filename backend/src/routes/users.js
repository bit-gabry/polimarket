import { Router } from 'express';
import {
  findUserById,
  toPublicUser,
  getPortfolio,
  listDraftsByCreator,
} from '../repositories/index.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Get authenticated user's profile, wallet portfolio, and created proposal drafts
router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await findUserById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const [portfolio, drafts] = await Promise.all([
      user.walletAddress ? getPortfolio(user.walletAddress) : Promise.resolve([]),
      listDraftsByCreator(user.id),
    ]);

    res.json({
      user: toPublicUser(user),
      portfolio,
      drafts,
    });
  } catch {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;