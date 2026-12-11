import { Router } from 'express';
import { findUserById, listMarketsForOracle, listUsersByRole, toPublicUser } from '../repositories/index.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

// List markets assigned to the authenticated oracle's paired wallet
router.get('/markets', requireAuth, requireRole('ORACLE_ADMIN'), async (req, res) => {
  try {
    const user = await findUserById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (!user.walletAddress) {
      return res.status(400).json({ error: 'Pair an Ethereum wallet before accessing oracle markets' });
    }

    const states = req.query.state
      ? String(req.query.state)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;

    const markets = await listMarketsForOracle(user.walletAddress, { states });
    res.json({ markets });
  } catch {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// List the accounts registered as representatives, with their paired wallet:
// an oracle approves them by adding the wallet to the MarketFactory whitelist
router.get('/representatives', requireAuth, requireRole('ORACLE_ADMIN'), async (_req, res) => {
  try {
    const users = await listUsersByRole('REPRESENTATIVE');
    const representatives = users.map((user) => {
      const { id, firstName, lastName, studentId, email, department, walletAddress, createdAt } = toPublicUser(user);
      return { id, firstName, lastName, studentId, email, department, walletAddress, createdAt };
    });
    res.json({ representatives });
  } catch {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;