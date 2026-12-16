// /users: the logged-in user.
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as users from '../services/userService.js';

const router = Router();

// Profile and on-chain positions of the paired wallet
router.get('/me', requireAuth, async (req, res) => {
  res.json(await users.getProfile(req.user.id));
});

// Stakes and claims of the paired wallet, newest first (profile "Movimenti")
router.get('/me/movements', requireAuth, async (req, res) => {
  res.json({ movements: await users.getMovements(req.user.id) });
});

export default router;
