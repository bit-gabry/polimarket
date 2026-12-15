// ERC-4361 (Sign-In with Ethereum) helpers shared by wallet login and the
// registration wizard.
import { getAddress } from 'ethers';
import { authService } from '../services/authService';
import { DEFAULT_CHAIN_ID } from '../config/constants';

/**
 * Normalizes an address to EIP-55 checksum format, throwing on invalid input.
 * @param {string} account
 * @returns {string}
 */
export function toChecksumAddress(account) {
  try {
    return getAddress(account);
  } catch {
    throw new Error('Indirizzo del wallet non valido.');
  }
}

/**
 * Builds an ERC-4361 Sign-In with Ethereum plaintext message.
 * @param {string} account
 * @param {string} nonce
 * @returns {string}
 */
export function buildSiweMessage(account, nonce) {
  const domain = window.location.host;
  const origin = window.location.origin;
  const statement =
    'Sign in with Ethereum to PoliMarket to authenticate your student/institutional profile.';
  const issuedAt = new Date().toISOString();
  const checksummedAccount = toChecksumAddress(account);

  return [
    `${domain} wants you to sign in with your Ethereum account:`,
    checksummedAccount,
    '',
    statement,
    '',
    `URI: ${origin}`,
    'Version: 1',
    `Chain ID: ${DEFAULT_CHAIN_ID}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
  ].join('\n');
}

/**
 * Requests a fresh nonce and signs the SIWE message with the wallet.
 * @param {string} account
 * @param {import('ethers').Signer} signer
 * @param {{ anonymous?: boolean }} [options]
 * @returns {Promise<{ account: string, message: string, signature: string }>}
 */
export async function signSiwe(account, signer, { anonymous = false } = {}) {
  if (!account || !signer) {
    throw new Error('Wallet must be connected to perform Sign-In with Ethereum.');
  }
  const checksummedAccount = toChecksumAddress(account);
  const { nonce } = await authService.getNonce({ anonymous });
  const message = buildSiweMessage(checksummedAccount, nonce);
  const signature = await signer.signMessage(message);
  return { account: checksummedAccount, message, signature };
}
