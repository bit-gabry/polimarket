import { Router } from 'express';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { SiweMessage, generateNonce } from 'siwe';
import {
  createUser,
  findUserByEmail,
  findUserByWallet,
  pairWallet,
  toPublicUser,
  isUniqueViolation,
  isCheckViolation,
} from '../repositories/index.js';
import { getRedis, siweNonceKey, SIWE_NONCE_TTL } from '../redis/index.js';
import { requireAuth } from '../middleware/auth.js';
import { CHAIN_ID, JWT_SECRET, MIN_PASSWORD_LENGTH, SIWE_DOMAINS } from '../config/security.js';

const router = Router();

// Roles the registration wizard may ask for. On-chain permissions are still
// granted separately by the MarketFactory admin.
const REGISTRATION_ROLES = new Set(['STUDENT', 'REPRESENTATIVE', 'ORACLE_ADMIN']);
// Departments are stored as short codes (see the frontend department select).
const DEPARTMENTS = new Set(['DEI', 'DMMM', 'DIF', 'DICATECH', 'ARCOD']);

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
    {
      id: user.id,
      email: user.email,
      role: user.role,
      walletAddress: user.walletAddress ?? null,
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

function extractOptionalUserId(req) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET);
    return payload?.id ?? null;
  } catch {
    return null;
  }
}

const unauthorized = (message) => Object.assign(new Error(message), { status: 401 });

async function verifySiwePayload(message, signature, expectedUserId = null) {
  const siweMessage = new SiweMessage(message);
  // A signature obtained by another site, or for another chain, is not valid here
  if (!SIWE_DOMAINS.includes(siweMessage.domain)) throw unauthorized('SIWE message issued for another domain');
  if (Number(siweMessage.chainId) !== CHAIN_ID) throw unauthorized(`SIWE message must be signed for chain ${CHAIN_ID}`);
  const key = siweNonceKey(siweMessage.nonce);
  const raw = await getRedis().getdel(key);
  if (!raw) throw Object.assign(new Error('Invalid or expired nonce'), { status: 401 });

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw Object.assign(new Error('Malformed nonce payload'), { status: 401 });
  }

  if (parsed.userId !== expectedUserId) {
    throw Object.assign(new Error('Nonce does not belong to the active user session'), { status: 401 });
  }

  const { data } = await siweMessage.verify({ signature, nonce: siweMessage.nonce, domain: siweMessage.domain });
  return data.address.toLowerCase();
}

// Register an account. The frontend always sends a SIWE proof together with the
// selected wallet, so the account and its paired wallet are created atomically
// and a wallet can never belong to two profiles.
router.post('/register', async (req, res) => {
  const {
    first_name,
    last_name,
    student_id,
    email,
    password,
    role = 'STUDENT',
    department = 'DEI',
    wallet_address,
    siwe_message,
    siwe_signature,
  } = req.body ?? {};
  const fields = [first_name, last_name, student_id, email, password];
  if (fields.some((v) => typeof v !== 'string' || !v.trim())) {
    return res.status(400).json({ error: 'Missing required registration fields' });
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long` });
  }
  if (!REGISTRATION_ROLES.has(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }
  if (!DEPARTMENTS.has(department)) {
    return res.status(400).json({ error: 'Invalid department' });
  }

  // The wallet proof is optional at the HTTP level (admin scripts and the API
  // tests create accounts directly), but the registration UI always sends it.
  let walletAddress = null;
  const hasWalletProof =
    wallet_address !== undefined || siwe_message !== undefined || siwe_signature !== undefined;
  if (hasWalletProof) {
    if (typeof wallet_address !== 'string' || !siwe_message || !siwe_signature) {
      return res
        .status(400)
        .json({ error: 'wallet_address, siwe_message and siwe_signature are required together' });
    }
    let verified;
    try {
      verified = await verifySiwePayload(siwe_message, siwe_signature, null);
    } catch (err) {
      return res.status(err.status === 401 ? 401 : 400).json({ error: err.message || 'SIWE verification failed' });
    }
    if (verified !== wallet_address.toLowerCase()) {
      return res.status(401).json({ error: 'SIWE signature does not match wallet_address' });
    }
    if (await findUserByWallet(verified)) {
      return res.status(409).json({ error: 'Wallet already registered to another account' });
    }
    walletAddress = verified;
  }

  try {
    const user = await createUser({
      firstName: first_name.trim(),
      lastName: last_name.trim(),
      studentId: student_id.trim(),
      email: email.trim().toLowerCase(),
      passwordHash: hashPassword(password),
      role,
      department,
      walletAddress,
    });
    const publicUser = toPublicUser(user);
    res.status(201).json({ token: signUserToken(publicUser), user: publicUser });
  } catch (err) {
    if (isUniqueViolation(err)) {
      if (err.constraint === 'users_wallet_address_key') {
        return res.status(409).json({ error: 'Wallet already registered to another account' });
      }
      return res.status(409).json({ error: 'Email or student_id already registered' });
    }
    if (isCheckViolation(err)) return res.status(400).json({ error: 'Invalid email, department or role' });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Login with institutional email and password
router.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const user = await findUserByEmail(email.trim());
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const publicUser = toPublicUser(user);
    res.json({ token: signUserToken(publicUser), user: publicUser });
  } catch {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Issue single-use SIWE nonce bound to current userId (if authenticated)
router.get('/nonce', async (req, res) => {
  try {
    const nonce = generateNonce();
    const userId = extractOptionalUserId(req);
    await getRedis().set(siweNonceKey(nonce), JSON.stringify({ userId }), 'EX', SIWE_NONCE_TTL);
    res.json({ nonce });
  } catch {
    res.status(500).json({ error: 'Failed to generate nonce' });
  }
});

// Pair Ethereum wallet to authenticated user (verifies nonce userId matches session user)
router.post('/siwe/pair', requireAuth, async (req, res) => {
  const { message, signature } = req.body;
  if (!message || !signature) return res.status(400).json({ error: 'message and signature are required' });

  try {
    const walletAddress = await verifySiwePayload(message, signature, req.user.id);
    const updated = await pairWallet(req.user.id, walletAddress);
    if (!updated) return res.status(404).json({ error: 'User not found' });

    const publicUser = toPublicUser(updated);
    res.json({ token: signUserToken(publicUser), user: publicUser });
  } catch (err) {
    if (err.status === 401) return res.status(401).json({ error: err.message });
    if (isUniqueViolation(err)) return res.status(409).json({ error: 'Wallet already paired' });
    res.status(401).json({ error: 'SIWE verification failed' });
  }
});

// Login with paired wallet via SIWE
router.post('/siwe/login', async (req, res) => {
  const { message, signature } = req.body;
  if (!message || !signature) return res.status(400).json({ error: 'message and signature are required' });

  try {
    const walletAddress = await verifySiwePayload(message, signature, null);
    const user = await findUserByWallet(walletAddress);
    if (!user) return res.status(404).json({ error: 'Wallet not paired to any account' });

    const publicUser = toPublicUser(user);
    res.json({ token: signUserToken(publicUser), user: publicUser });
  } catch (err) {
    if (err.status === 401) return res.status(401).json({ error: err.message });
    res.status(401).json({ error: 'SIWE verification failed' });
  }
});

export default router;