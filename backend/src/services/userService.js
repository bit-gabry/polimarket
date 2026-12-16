// The logged-in user: profile, on-chain positions and movements of the paired wallet.
import { findUserById, toPublicUser, getPortfolio, listMovements } from '../repositories/index.js';
import { notFound } from '../http/errors.js';

/**
 * User of a valid session. Throws 404 if the account was deleted meanwhile.
 * @returns {Promise<import('../repositories/userRepository.js').User>}
 */
export async function requireUser(userId) {
  const user = await findUserById(userId);
  if (!user) throw notFound('User not found');
  return user;
}

/** GET /users/me: public profile and positions of the paired wallet. */
export async function getProfile(userId) {
  const user = await requireUser(userId);
  const portfolio = user.walletAddress ? await getPortfolio(user.walletAddress) : [];
  return { user: toPublicUser(user), portfolio };
}

/** Stakes and claims of the paired wallet, newest first (profile "Movimenti"). */
export async function getMovements(userId) {
  const user = await requireUser(userId);
  return user.walletAddress ? listMovements(user.walletAddress) : [];
}
