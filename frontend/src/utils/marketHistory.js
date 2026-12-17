// Probability history of a market rebuilt from its confirmed stakes: after each
// stake the IN_FAVOR share of the pool, in percent (50% while the pool is empty).

const WINDOW_MS = { '6H': 6 * 3600e3, '1D': 24 * 3600e3, '1W': 7 * 24 * 3600e3, MAX: Infinity };

/**
 * @param {{ outcome: string, amount: string, blockTime: string }[]} stakes in any order
 * @param {'6H'|'1D'|'1W'|'MAX'} timeframe
 * @param {number} [now]
 * @returns {{ t: number, v: number }[]} points sorted by time, last point = now
 */
export function buildProbabilityHistory(stakes, timeframe = 'MAX', now = Date.now()) {
  const sorted = [...stakes]
    .filter((s) => s.blockTime)
    .sort((a, b) => new Date(a.blockTime) - new Date(b.blockTime));

  let inFavor = 0n;
  let total = 0n;
  const pct = () => (total === 0n ? 50 : Number((inFavor * 1000n) / total) / 10);
  const points = [];
  if (sorted.length) points.push({ t: new Date(sorted[0].blockTime).getTime() - 1, v: 50 });
  for (const s of sorted) {
    const amount = BigInt(s.amount || 0);
    total += amount;
    if (s.outcome === 'IN_FAVOR') inFavor += amount;
    points.push({ t: new Date(s.blockTime).getTime(), v: pct() });
  }
  points.push({ t: now, v: pct() });

  // keep the window, starting from the value it had when the window opened
  const from = now - (WINDOW_MS[timeframe] ?? Infinity);
  const inside = points.filter((p) => p.t >= from);
  const before = points.filter((p) => p.t < from).at(-1);
  return before ? [{ t: from, v: before.v }, ...inside] : inside;
}
