// Accounts and sessions: registration (optionally with the wallet proven by
// SIWE), email/password login, SIWE wallet pairing and wallet login.
import {
  createUser,
  findUserByEmail,
  findUserByWallet,
  pairWallet as storeWalletPairing,
  toPublicUser,
  isUniqueViolation,
  isCheckViolation,
} from '../repositories/index.js';
import { MIN_PASSWORD_LENGTH } from '../config/security.js';
import { hashPassword, verifyPassword } from '../auth/password.js';
import { signUserToken } from '../auth/tokens.js';
import { issueNonce, verifySiwePayload } from '../auth/siwe.js';
import { HttpError, badRequest, conflict, notFound, unauthorized } from '../http/errors.js';
import { DEPARTMENTS, USER_ROLES } from '../domain/users.js';

// Roles the registration wizard may ask for. On-chain permissions are still
// granted separately by the MarketFactory admin.
const REGISTRATION_ROLES = new Set(USER_ROLES);

/** { token, user } answered by every successful login. */
function session(user) {
  const publicUser = toPublicUser(user);
  return { token: signUserToken(publicUser), user: publicUser };
}

/**
 * Optional wallet proof of the registration: wallet_address, siwe_message and
 * siwe_signature come together. Returns the verified address, or null when the
 * request has no proof (admin scripts and API tests create accounts directly).
 */
async function verifiedRegistrationWallet({ wallet_address, siwe_message, siwe_signature }) {
  const hasWalletProof = wallet_address !== undefined || siwe_message !== undefined || siwe_signature !== undefined;
  if (!hasWalletProof) return null;
  if (typeof wallet_address !== 'string' || !siwe_message || !siwe_signature) {
    throw badRequest('wallet_address, siwe_message and siwe_signature are required together');
  }

  let verified;
  try {
    verified = await verifySiwePayload(siwe_message, siwe_signature, null);
  } catch (err) {
    throw new HttpError(err.status === 401 ? 401 : 400, err.message || 'SIWE verification failed');
  }
  if (verified !== wallet_address.toLowerCase()) throw unauthorized('SIWE signature does not match wallet_address');
  if (await findUserByWallet(verified)) throw conflict('Wallet already registered to another account');
  return verified;
}

/**
 * Registers an account. The frontend always sends a SIWE proof together with
 * the selected wallet, so the account and its paired wallet are created
 * atomically and a wallet can never belong to two profiles.
 * @param {object} body POST /auth/register body
 * @returns {Promise<{ token: string, user: object }>}
 */
export async function register(body) {
  const { first_name, last_name, student_id, email, password, role = 'STUDENT', department = 'DEI' } = body;
  const fields = [first_name, last_name, student_id, email, password];
  if (fields.some((v) => typeof v !== 'string' || !v.trim())) throw badRequest('Missing required registration fields');
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw badRequest(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long`);
  }
  if (!REGISTRATION_ROLES.has(role)) throw badRequest('Invalid role');
  if (!DEPARTMENTS.includes(department)) throw badRequest('Invalid department');

  const walletAddress = await verifiedRegistrationWallet(body);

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
    return session(user);
  } catch (err) {
    if (isUniqueViolation(err)) {
      if (err.constraint === 'users_wallet_address_key') throw conflict('Wallet already registered to another account');
      throw conflict('Email or student_id already registered');
    }
    if (isCheckViolation(err)) throw badRequest('Invalid email, department or role');
    throw err;
  }
}

/**
 * Login with institutional email and password.
 * @returns {Promise<{ token: string, user: object }>}
 */
export async function login({ email, password }) {
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    throw badRequest('Email and password are required');
  }
  const user = await findUserByEmail(email.trim());
  if (!user || !verifyPassword(password, user.passwordHash)) throw unauthorized('Invalid credentials');
  return session(user);
}

/** Single-use SIWE nonce, bound to the logged-in user if there is one. */
export async function createNonce(userId) {
  try {
    return await issueNonce(userId);
  } catch {
    throw new HttpError(500, 'Failed to generate nonce');
  }
}

function requireSiweFields({ message, signature }) {
  if (!message || !signature) throw badRequest('message and signature are required');
}

/** SIWE failures other than the 401s of verifySiwePayload count as a bad signature. */
const siweFailure = (err) => (err instanceof HttpError && err.status === 401 ? err : unauthorized('SIWE verification failed'));

/**
 * Pairs the wallet that signed the message with the logged-in user (the nonce
 * must have been issued to that user).
 * @returns {Promise<{ token: string, user: object }>} new token with the wallet
 */
export async function pairWallet(userId, body) {
  requireSiweFields(body);
  let updated;
  try {
    const walletAddress = await verifySiwePayload(body.message, body.signature, userId);
    updated = await storeWalletPairing(userId, walletAddress);
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict('Wallet already paired');
    throw siweFailure(err);
  }
  if (!updated) throw notFound('User not found');
  return session(updated);
}

/**
 * Login with a wallet already paired to an account.
 * @returns {Promise<{ token: string, user: object }>}
 */
export async function walletLogin(body) {
  requireSiweFields(body);
  let user;
  try {
    const walletAddress = await verifySiwePayload(body.message, body.signature, null);
    user = await findUserByWallet(walletAddress);
  } catch (err) {
    throw siweFailure(err);
  }
  if (!user) throw notFound('Wallet not paired to any account');
  return session(user);
}
