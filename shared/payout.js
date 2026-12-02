// Off-chain mirror of ParimutuelStrategy.payout, in exact integer Wei
// arithmetic. Use it for odds previews in the backend and in the frontend:
// test-vectors/payouts.json proves it matches the contract.
// Amounts can be bigint, integer numbers or decimal strings.

/**
 * Payout of a winning stake: stake * totalPool / winningPool, rounded down.
 * @returns {bigint} Wei
 * @throws {RangeError} if winningPool is 0 (the contract reverts)
 */
export function parimutuelPayout(stake, winningPool, totalPool) {
  const winning = BigInt(winningPool);
  if (winning <= 0n) throw new RangeError('Winning pool must be > 0');
  return (BigInt(stake) * BigInt(totalPool)) / winning;
}

/**
 * Payout per 1 Wei staked on a side, scaled by 1e18 (the multiplierInFavor /
 * multiplierAgainst fields of the Redis odds cache). 0n if the side is empty.
 * @returns {bigint}
 */
export function payoutMultiplier(sidePool, totalPool) {
  const side = BigInt(sidePool);
  return side === 0n ? 0n : (BigInt(totalPool) * 10n ** 18n) / side;
}
