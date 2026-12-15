// Sign-In with Ethereum (ERC-4361): single-use nonces stored in Redis and
// verification of the signed message.
import { SiweMessage, generateNonce } from 'siwe';
import { getRedis, siweNonceKey, SIWE_NONCE_TTL } from '../redis/index.js';
import { CHAIN_ID, SIWE_DOMAINS } from '../config/security.js';
import { unauthorized } from '../http/errors.js';

/**
 * New nonce, valid SIWE_NONCE_TTL seconds and bound to the user who asked for
 * it (null for an anonymous request: registration or wallet login).
 * @param {number | null} userId
 * @returns {Promise<string>}
 */
export async function issueNonce(userId) {
  const nonce = generateNonce();
  await getRedis().set(siweNonceKey(nonce), JSON.stringify({ userId }), 'EX', SIWE_NONCE_TTL);
  return nonce;
}

/**
 * Verifies a signed SIWE message and consumes its nonce.
 * Throws an HttpError 401 for a message that is not valid here (other domain or
 * chain, unknown, expired or foreign nonce); the siwe library throws its own
 * errors for a malformed message or a wrong signature.
 *
 * @param {string} message      prepared SIWE message
 * @param {string} signature
 * @param {number | null} expectedUserId  user the nonce must belong to
 * @returns {Promise<string>} lowercase address of the signer
 */
export async function verifySiwePayload(message, signature, expectedUserId = null) {
  const siweMessage = new SiweMessage(message);
  // A signature obtained by another site, or for another chain, is not valid here
  if (!SIWE_DOMAINS.includes(siweMessage.domain)) throw unauthorized('SIWE message issued for another domain');
  if (Number(siweMessage.chainId) !== CHAIN_ID) throw unauthorized(`SIWE message must be signed for chain ${CHAIN_ID}`);

  const raw = await getRedis().getdel(siweNonceKey(siweMessage.nonce));
  if (!raw) throw unauthorized('Invalid or expired nonce');

  let nonceOwner;
  try {
    nonceOwner = JSON.parse(raw);
  } catch {
    throw unauthorized('Malformed nonce payload');
  }
  if (nonceOwner.userId !== expectedUserId) throw unauthorized('Nonce does not belong to the active user session');

  const { data } = await siweMessage.verify({ signature, nonce: siweMessage.nonce, domain: siweMessage.domain });
  return data.address.toLowerCase();
}
