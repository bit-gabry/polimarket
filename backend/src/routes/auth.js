// /auth: registration, email/password login and Sign-In with Ethereum.
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { optionalUserId } from '../auth/tokens.js';
import * as auth from '../services/authService.js';

const router = Router();

// Register an account, optionally with the wallet proven by a SIWE signature
router.post('/register', async (req, res) => {
  res.status(201).json(await auth.register(req.body ?? {}));
});

// Login with institutional email and password
router.post('/login', async (req, res) => {
  res.json(await auth.login(req.body ?? {}));
});

// Issue single-use SIWE nonce bound to current userId (if authenticated)
router.get('/nonce', async (req, res) => {
  res.json({ nonce: await auth.createNonce(optionalUserId(req.headers.authorization)) });
});

// Pair Ethereum wallet to authenticated user (verifies nonce userId matches session user)
router.post('/siwe/pair', requireAuth, async (req, res) => {
  res.json(await auth.pairWallet(req.user.id, req.body ?? {}));
});

// Login with paired wallet via SIWE
router.post('/siwe/login', async (req, res) => {
  res.json(await auth.walletLogin(req.body ?? {}));
});

export default router;
