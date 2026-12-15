// Pure domain helpers for user wallet pairing, portfolio positions, and claim entitlement.

import { MARKET_STATES, MARKET_OUTCOMES } from '../config/constants.js';

export function getPairedWallet(user) {
  return user?.walletAddress || user?.wallet_address || '';
}

export function positionSummary(position) {
  const inFavor = BigInt(position.stakedInFavor || 0);
  const against = BigInt(position.stakedAgainst || 0);
  const side = inFavor > 0n && against > 0n ? 'both' : inFavor > 0n ? 'yes' : 'no';
  return {
    side,
    amount: (inFavor + against).toString(),
    label: side === 'both' ? 'Misto' : side === 'yes' ? 'Sì' : 'No',
    variant: side === 'both' ? 'cat' : side === 'yes' ? 'open' : 'resolved-no',
  };
}

/** What claim() would pay: winning side if RESOLVED, everything if CANCELLED. */
export function hasEntitlement(position) {
  const inFavor = BigInt(position.stakedInFavor || 0);
  const against = BigInt(position.stakedAgainst || 0);
  if (position.state === MARKET_STATES.CANCELLED) return inFavor + against > 0n;
  if (position.state !== MARKET_STATES.RESOLVED) return false;
  return position.winningOutcome === MARKET_OUTCOMES.IN_FAVOR ? inFavor > 0n : against > 0n;
}

export function splitPositionsByStatus(positions) {
  const activePositions = positions.filter(
    (p) => p.state === MARKET_STATES.OPEN || p.state === MARKET_STATES.PENDING
  );
  const closedPositions = positions.filter(
    (p) => p.state === MARKET_STATES.RESOLVED || p.state === MARKET_STATES.CANCELLED
  );
  return { activePositions, closedPositions };
}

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
