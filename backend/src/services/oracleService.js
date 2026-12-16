// Oracle portal: markets assigned to the oracle's wallet and the accounts
// registered as representatives, which an oracle approves on-chain.
import { listMarketsForOracle, listUsersByRole, toPublicUser } from '../repositories/index.js';
import { badRequest } from '../http/errors.js';
import { requireUser } from './userService.js';

/**
 * Markets whose committee includes the paired wallet of the oracle.
 * @param {number} userId
 * @param {{ states?: string[] }} filters
 */
export async function listAssignedMarkets(userId, { states }) {
  const user = await requireUser(userId);
  if (!user.walletAddress) throw badRequest('Pair an Ethereum wallet before accessing oracle markets');
  return listMarketsForOracle(user.walletAddress, { states });
}

/** Fields of a representative shown to the oracles. */
function toRepresentativeView(user) {
  const { id, firstName, lastName, studentId, email, department, walletAddress, createdAt } = toPublicUser(user);
  return { id, firstName, lastName, studentId, email, department, walletAddress, createdAt };
}

/**
 * Accounts registered as representatives, with their paired wallet: an oracle
 * approves them by adding the wallet to the MarketFactory whitelist.
 */
export async function listRepresentatives() {
  return (await listUsersByRole('REPRESENTATIVE')).map(toRepresentativeView);
}
