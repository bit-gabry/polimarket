// Utility formatting functions for ETH

import { formatEther } from 'ethers';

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


export function formatOddsMultiplier(winningStake, totalPool) {
  if (!winningStake || !totalPool || BigInt(winningStake) === 0n) return '1.00x';
  try {
    const ratio = Number(totalPool) / Number(winningStake);
    return `${ratio.toFixed(2)}x`;
  } catch {
    return '1.00x';
  }
}
