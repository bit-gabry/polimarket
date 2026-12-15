// Security settings of the API gateway, read once from the environment.
import crypto from 'node:crypto';

const list = (value) =>
  String(value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * Secret that signs the session JWTs. Without JWT_SECRET a random one is
 * generated at startup: nobody can forge tokens, but sessions end when the API
 * restarts. Set it (at least 32 characters) to run more than one gateway.
 */
export const JWT_SECRET = (() => {
  const secret = process.env.JWT_SECRET;
  if (secret) {
    if (secret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters long');
    return secret;
  }
  console.warn('[security] JWT_SECRET not set: using a random secret, sessions end when the API restarts');
  return crypto.randomBytes(32).toString('hex');
})();

/** Browser origins allowed by CORS (REST and Socket.IO). */
export const FRONTEND_ORIGINS = list(
  process.env.FRONTEND_ORIGINS || 'http://localhost,http://127.0.0.1,http://localhost:3000,http://localhost:5173',
);

/** Hosts a SIWE message may be issued for: by default the frontend origins. */
export const SIWE_DOMAINS = list(process.env.SIWE_DOMAINS).length
  ? list(process.env.SIWE_DOMAINS)
  : FRONTEND_ORIGINS.map((origin) => new URL(origin).host);

/** Chain the wallets must sign for (Hardhat 31337, Sepolia 11155111). */
export const CHAIN_ID = Number(process.env.CHAIN_ID || 31337);

/** Minimum password length for institutional accounts. */
export const MIN_PASSWORD_LENGTH = 8;
