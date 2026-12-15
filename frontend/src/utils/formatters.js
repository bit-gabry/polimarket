// Utility formatting functions for ETH, addresses, odds, and user display identity.

import { formatEther } from 'ethers';

export const ROLE_LABELS = {
  ORACLE_ADMIN: 'ORACLE',
  REPRESENTATIVE: 'RAPPRESENTANTE',
  STUDENT: 'STUDENT',
};

/**
 * Converts a string to Title Case word by word.
 * @param {string|null|undefined} value
 * @returns {string}
 */
export function formatTitleCase(value) {
  return String(value || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Maps an internal role constant (`ORACLE_ADMIN`, `REPRESENTATIVE`, `STUDENT`) to its UI badge label.
 * @param {string|null|undefined} role
 * @returns {string|null|undefined}
 */
export function formatRoleLabel(role) {
  return ROLE_LABELS[role] || role;
}

/**
 * Formats a user's display name (`First Last`, falling back to email local-part or `fallback`).
 * @param {{ firstName?: string, lastName?: string, email?: string } | null | undefined} user
 * @param {string} [fallback='Utente']
 * @returns {string}
 */
export function formatUserDisplayName(user, fallback = 'Utente') {
  const first = formatTitleCase(user?.firstName);
  const last = formatTitleCase(user?.lastName);
  return [first, last].filter(Boolean).join(' ') || user?.email?.split('@')[0] || fallback;
}

/**
 * Extracts 2-letter uppercase initials from a user's name or first letter of email.
 * @param {{ firstName?: string, lastName?: string, email?: string } | null | undefined} user
 * @returns {string}
 */
export function getUserInitials(user) {
  const first = formatTitleCase(user?.firstName);
  const last = formatTitleCase(user?.lastName);
  return first && last
    ? `${first[0]}${last[0]}`
    : (user?.email?.[0] || 'U').toUpperCase();
}

/**
 * Abbreviates an Ethereum address or tx hash as `0x1234...abcd`.
 * @param {string|null|undefined} address
 * @param {number} [startLength=6]
 * @param {number} [endLength=4]
 * @returns {string}
 */
export function formatEthAddress(address, startLength = 6, endLength = 4) {
  if (!address || typeof address !== 'string') return '';
  if (address.length <= startLength + endLength) return address;
  return `${address.slice(0, startLength)}...${address.slice(-endLength)}`;
}

/**
 * Formats a wei integer/string into ETH truncated (not rounded) to `maxDecimals`.
 * @param {string|number|bigint|null|undefined} weiAmount
 * @param {number} [maxDecimals=4]
 * @returns {string}
 */
export function formatWeiToEth(weiAmount, maxDecimals = 4) {
  if (weiAmount === undefined || weiAmount === null) return '0';
  try {
    const ethStr = formatEther(weiAmount.toString());
    const [whole, decimals] = ethStr.split('.');
    if (!decimals) return whole;
    const truncatedDecimals = decimals.slice(0, maxDecimals);
    return truncatedDecimals.length > 0 ? `${whole}.${truncatedDecimals}` : whole;
  } catch (error) {
    console.error('Error formatting wei to eth:', error);
    return '0';
  }
}

/**
 * Formats basis points (e.g. `7000`) into a percentage string (`'70.0%'`).
 * @param {number|string|null|undefined} basisPoints
 * @returns {string}
 */
export function formatBasisPoints(basisPoints) {
  if (basisPoints === undefined || basisPoints === null) return '0%';
  const num = Number(basisPoints) / 100;
  return `${num.toFixed(1)}%`;
}

/**
 * Computes payout per 1 ETH staked on a side with integer arithmetic of `ParimutuelStrategy`.
 * Returns `'—'` when nobody has staked on that side yet.
 * @param {string|number|bigint|null|undefined} winningStake
 * @param {string|number|bigint|null|undefined} totalPool
 * @returns {string}
 */
export function formatOddsMultiplier(winningStake, totalPool) {
  try {
    const side = BigInt(winningStake || 0);
    if (side === 0n) return '—';
    const hundredths = (BigInt(totalPool || 0) * 100n) / side;
    return `${hundredths / 100n}.${(hundredths % 100n).toString().padStart(2, '0')}x`;
  } catch {
    return '—';
  }
}
