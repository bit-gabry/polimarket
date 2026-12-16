// Password hashing for institutional accounts: scrypt with a random salt,
// stored as "salt:hash" in hex (users.password_hash).
import crypto from 'node:crypto';

const KEY_LENGTH = 64;

/** @returns {string} "salt:hash" */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, KEY_LENGTH).toString('hex');
  return `${salt}:${hash}`;
}

/** Constant-time comparison with a stored "salt:hash". */
export function verifyPassword(password, stored) {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, KEY_LENGTH);
  const keyBuf = Buffer.from(key, 'hex');
  return derived.length === keyBuf.length && crypto.timingSafeEqual(derived, keyBuf);
}
