// /oracle: portal of the oracle committee.
import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { parseStateFilter } from '../http/params.js';
import * as oracle from '../services/oracleService.js';

const router = Router();
const oracleOnly = [requireAuth, requireRole('ORACLE_ADMIN')];

// Markets assigned to the authenticated oracle's paired wallet
router.get('/markets', ...oracleOnly, async (req, res) => {
  const states = parseStateFilter(req.query.state);
  res.json({ markets: await oracle.listAssignedMarkets(req.user.id, { states }) });
});

// Accounts registered as representatives, to approve on-chain
router.get('/representatives', ...oracleOnly, async (_req, res) => {
  res.json({ representatives: await oracle.listRepresentatives() });
});

export default router;
