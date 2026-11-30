// Checks shared/payout.js against the vectors generated from the contract.
//   cd shared && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parimutuelPayout, payoutMultiplier } from './payout.js';

const vectors = JSON.parse(readFileSync(new URL('./test-vectors/payouts.json', import.meta.url), 'utf8'));

test('single payouts match the contract', () => {
  for (const v of vectors.cases) {
    assert.equal(parimutuelPayout(v.stake, v.winningPool, v.totalPool).toString(), v.payout, v.name);
  }
});

test('reverting inputs throw', () => {
  for (const v of vectors.reverts) {
    assert.throws(() => parimutuelPayout(v.stake, v.winningPool, v.totalPool), RangeError, v.name);
  }
});

test('full scenarios: payouts, total paid and dust', () => {
  for (const s of vectors.scenarios) {
    const winningPool = s.winningOutcome === 'IN_FAVOR' ? s.totalInFavor : s.totalAgainst;
    let paid = 0n;
    for (const p of s.payouts) {
      const amount = parimutuelPayout(p.winningStake, winningPool, s.totalPool);
      assert.equal(amount.toString(), p.payout, `${s.name} / ${p.user}`);
      paid += amount;
    }
    assert.equal(paid.toString(), s.totalPaid, s.name);
    assert.equal((BigInt(s.totalPool) - paid).toString(), s.dust, s.name);
    assert.ok(paid <= BigInt(s.totalPool), `${s.name}: never pays more than the pool`);
  }
});

test('multiplier is the payout of 1 ETH, scaled by 1e18', () => {
  assert.equal(payoutMultiplier(3n * 10n ** 18n, 4n * 10n ** 18n), 1333333333333333333n);
  assert.equal(payoutMultiplier(0, 10), 0n);
});
