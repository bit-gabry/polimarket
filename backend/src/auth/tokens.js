// Session tokens: JWT signed with JWT_SECRET, valid 24 hours. The role is
// inside the token, so a role change takes effect at the next login.
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../config/security.js';

const TOKEN_LIFETIME = '24h';

/** @param {{ id: number, email: string, role: string, walletAddress?: string | null }} user */
export function signUserToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      walletAddress: user.walletAddress ?? null,
    },
    JWT_SECRET,
    { expiresIn: TOKEN_LIFETIME },
  );
}

/** Payload of a valid token. Throws if the token is invalid or expired. */
export function verifyUserToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

/** Token of an "Authorization: Bearer <token>" header, or null. */
export function bearerToken(header) {
  return typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : null;
}

/** User id of a valid bearer token, or null (anonymous request or bad token). */
export function optionalUserId(header) {
  const token = bearerToken(header);
  if (!token) return null;
  try {
    return verifyUserToken(token)?.id ?? null;
  } catch {
    return null;
  }
}
