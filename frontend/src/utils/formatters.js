// Utility formatting functions for ETH, addresses, odds, and user display identity.

import { formatEther } from 'ethers';

export const ROLE_LABELS = {
  ORACLE_ADMIN: 'ORACLE',
  REPRESENTATIVE: 'RAPPRESENTANTE',
  STUDENT: 'STUDENT',
};

export function formatTitleCase(value) {
  return String(value || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export function formatRoleLabel(role) {
  return ROLE_LABELS[role] || role;
}

export function formatUserDisplayName(user, fallback = 'Utente') {
  const first = formatTitleCase(user?.firstName);
  const last = formatTitleCase(user?.lastName);
  return [first, last].filter(Boolean).join(' ') || user?.email?.split('@')[0] || fallback;
}

export function getUserInitials(user) {
  const first = formatTitleCase(user?.firstName);
  const last = formatTitleCase(user?.lastName);
  return first && last
    ? `${first[0]}${last[0]}`
    : (user?.email?.[0] || 'U').toUpperCase();
}

export function formatEthAddress(address, startLength = 6, endLength = 4) {
  if (!address || typeof address !== 'string') return '';
  if (address.length <= startLength + endLength) return address;
  return `${address.slice(0, startLength)}...${address.slice(-endLength)}`;
}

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

export function formatBasisPoints(basisPoints) {
  if (basisPoints === undefined || basisPoints === null) return '0%';
  const num = Number(basisPoints) / 100;
  return `${num.toFixed(1)}%`;
}

// Payout per 1 ETH staked on a side, with the integer arithmetic of
// ParimutuelStrategy (rounded down). '—' when nobody staked on that side yet.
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
