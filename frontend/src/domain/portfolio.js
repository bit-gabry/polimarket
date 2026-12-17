// Pure domain helpers for user wallet pairing, portfolio positions, and claim entitlement.

import { MARKET_STATES, MARKET_OUTCOMES } from '../config/constants.js';

/**
 * Extracts the paired wallet address from a user object (camelCase or snake_case).
 * @param {object | null | undefined} user
 * @returns {string}
 */
export function getPairedWallet(user) {
  return user?.walletAddress || user?.wallet_address || '';
}

/**
 * Summarizes a user's stake exposure on a market (`yes`, `no`, or `both`).
 * @param {{ stakedInFavor?: string|bigint, stakedAgainst?: string|bigint }} position
 * @returns {{ side: 'yes'|'no'|'both', amount: string, label: string, variant: string }}
 */
export function positionSummary(position) {
  const inFavor = BigInt(position.stakedInFavor || 0);
  const against = BigInt(position.stakedAgainst || 0);
  const side = inFavor > 0n && against > 0n ? 'both' : inFavor > 0n ? 'yes' : 'no';
  return {
    side,
    amount: (inFavor + against).toString(),
    label: side === 'both' ? 'Mixed' : side === 'yes' ? 'Yes' : 'No',
    variant: side === 'both' ? 'cat' : side === 'yes' ? 'open' : 'resolved-no',
  };
}

/**
 * Checks whether a closed position can be claimed on-chain:
 * winning side if RESOLVED, any positive stake if CANCELLED.
 * @param {{ state: string, winningOutcome?: string, stakedInFavor?: string|bigint, stakedAgainst?: string|bigint }} position
 * @returns {boolean}
 */
export function hasEntitlement(position) {
  const inFavor = BigInt(position.stakedInFavor || 0);
  const against = BigInt(position.stakedAgainst || 0);
  if (position.state === MARKET_STATES.CANCELLED) return inFavor + against > 0n;
  if (position.state !== MARKET_STATES.RESOLVED) return false;
  return position.winningOutcome === MARKET_OUTCOMES.IN_FAVOR ? inFavor > 0n : against > 0n;
}

/**
 * Splits portfolio positions into active (`OPEN`/`PENDING`) and closed (`RESOLVED`/`CANCELLED`).
 * @param {object[]} positions
 * @returns {{ activePositions: object[], closedPositions: object[] }}
 */
export function splitPositionsByStatus(positions) {
  const activePositions = positions.filter(
    (p) => p.state === MARKET_STATES.OPEN || p.state === MARKET_STATES.PENDING
  );
  const closedPositions = positions.filter(
    (p) => p.state === MARKET_STATES.RESOLVED || p.state === MARKET_STATES.CANCELLED
  );
  return { activePositions, closedPositions };
}

/**
 * Resolves display amount and tx hash for a closed position, falling back to
 * the original stake movement for unclaimed cancelled markets.
 * @param {object} position
 * @param {Record<string, { amount: string|null, txHash: string }>} [localClaims]
 * @param {object[]} [movements]
 * @returns {{ claim: { amount: string|null, txHash: string } | null, isCancelled: boolean, amount: string|null, txHash: string|null }}
 */
export function resolveClosedPositionDisplay(position, localClaims = {}, movements = []) {
  const claim = position.claim ?? localClaims[position.marketId] ?? null;
  const isCancelled = position.state === MARKET_STATES.CANCELLED;
  // Before the refund is claimed, a cancelled market still shows the
  // reimbursable stake and the transaction of the original stake.
  const refundAmount = isCancelled
    ? (BigInt(position.stakedInFavor || 0) + BigInt(position.stakedAgainst || 0)).toString()
    : null;
  const stakeTxHash = isCancelled
    ? movements.find((m) => m.type === 'STAKE' && m.marketId === position.marketId)?.txHash
    : null;

  return {
    claim,
    isCancelled,
    amount: claim?.amount || refundAmount,
    txHash: claim?.txHash || stakeTxHash,
  };
}
