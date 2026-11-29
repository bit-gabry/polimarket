import { Router } from 'express';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { SiweMessage, generateNonce } from 'siwe';
import { pool } from '../config/db.js';
import { redis } from '../config/redis.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const NONCE_TTL_SECONDS = 300;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  return derived.length === keyBuf.length && crypto.timingSafeEqual(derived, keyBuf);
}

function signUserToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, wallet_address: user.wallet_address },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

async function verifySiwePayload(message, signature) {
  const siweMessage = new SiweMessage(message);
  const consumed = await redis.getDel(`siwe:nonce:${siweMessage.nonce}`);
  if (!consumed) throw Object.assign(new Error('Invalid or expired nonce'), { status: 401 });
  const { data } = await siweMessage.verify({ signature, nonce: siweMessage.nonce });
  return data.address.toLowerCase();
}

// Register institutional student account
router.post('/register', async (req, res) => {
  const { first_name, last_name, student_id, email, password } = req.body;
  if (!first_name || !last_name || !student_id || !email || !password) {
    return res.status(400).json({ error: 'Missing required registration fields' });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO users (first_name, last_name, student_id, email, password_hash)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, first_name, last_name, student_id, email, role, wallet_address`,
      [first_name.trim(), last_name.trim(), student_id.trim(), email.trim().toLowerCase(), hashPassword(password)]
    );
    const user = rows[0];
    res.status(201).json({ token: signUserToken(user), user });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Email or student_id already registered' });
    if (err.code === '23514') return res.status(400).json({ error: 'Invalid email format' });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Login with institutional email and password
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

  try {
    const { rows } = await pool.query(
      `SELECT id, first_name, last_name, student_id, email, password_hash, role, wallet_address
       FROM users WHERE lower(email) = lower($1)`,
      [email.trim()]
    );
    const user = rows[0];
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    delete user.password_hash;
    res.json({ token: signUserToken(user), user });
  } catch {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Issue single-use SIWE nonce (5m TTL)
router.get('/nonce', async (_req, res) => {
  try {
    const nonce = generateNonce();
    await redis.set(`siwe:nonce:${nonce}`, '1', { EX: NONCE_TTL_SECONDS });
    res.json({ nonce });
  } catch {
    res.status(500).json({ error: 'Failed to generate nonce' });
  }
});

// Pair Ethereum wallet to authenticated user
router.post('/siwe/pair', requireAuth, async (req, res) => {
  const { message, signature } = req.body;
  if (!message || !signature) return res.status(400).json({ error: 'message and signature are required' });

  try {
    const walletAddress = await verifySiwePayload(message, signature);
    const { rows } = await pool.query(
      `UPDATE users SET wallet_address = $1, wallet_paired_at = now()
       WHERE id = $2
       RETURNING id, first_name, last_name, student_id, email, role, wallet_address, wallet_paired_at`,
      [walletAddress, req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'User not found' });

    const user = rows[0];
    res.json({ token: signUserToken(user), user });
  } catch (err) {
    if (err.status === 401) return res.status(401).json({ error: err.message });
    if (err.code === '23505') return res.status(409).json({ error: 'Wallet already paired' });
    res.status(401).json({ error: 'SIWE verification failed' });
  }
});

// Login with paired wallet via SIWE
router.post('/siwe/login', async (req, res) => {
  const { message, signature } = req.body;
  if (!message || !signature) return res.status(400).json({ error: 'message and signature are required' });

  try {
    const walletAddress = await verifySiwePayload(message, signature);
    const { rows } = await pool.query(
      `SELECT id, first_name, last_name, student_id, email, role, wallet_address
       FROM users WHERE wallet_address = $1`,
      [walletAddress]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Wallet not paired to any account' });

    res.json({ token: signUserToken(rows[0]), user: rows[0] });
  } catch (err) {
    if (err.status === 401) return res.status(401).json({ error: err.message });
    res.status(401).json({ error: 'SIWE verification failed' });
  }
});

export default router;