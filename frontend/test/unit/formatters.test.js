import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatEthAddress,
  formatWeiToEth,
  formatBasisPoints,
  formatOddsMultiplier,
  formatTitleCase,
  formatRoleLabel,
  formatUserDisplayName,
  getUserInitials,
} from '../../src/utils/formatters.js';

describe('formatters', () => {
  it('abbreviates Ethereum addresses and leaves short/invalid values untouched', () => {
    assert.equal(
      formatEthAddress('0x1234567890abcdef1234567890abcdef12345678'),
      '0x1234...5678'
    );
    assert.equal(formatEthAddress('0x1234', 6, 4), '0x1234');
    assert.equal(formatEthAddress(null), '');
    assert.equal(formatEthAddress(''), '');
  });

  it('formats wei amounts to ETH truncated to maxDecimals', () => {
    assert.equal(formatWeiToEth('1000000000000000000'), '1.0');
    assert.equal(formatWeiToEth('1234567890000000000', 4), '1.2345');
    assert.equal(formatWeiToEth('250000000000000000', 2), '0.25');
    assert.equal(formatWeiToEth(null), '0');
    assert.equal(formatWeiToEth(undefined), '0');
  });

  it('formats basis points into percentage strings', () => {
    assert.equal(formatBasisPoints(7000), '70.0%');
    assert.equal(formatBasisPoints('5550'), '55.5%');
    assert.equal(formatBasisPoints(null), '0%');
  });

  it('computes parimutuel odds multipliers with integer floor arithmetic', () => {
    assert.equal(formatOddsMultiplier('0', '1000000000000000000'), '-');
    assert.equal(
      formatOddsMultiplier('1000000000000000000', '3000000000000000000'),
      '3.00x'
    );
    assert.equal(formatOddsMultiplier(3n, 10n), '3.33x');
  });

  it('formats title-case names, role labels, display names, and initials consistently', () => {
    assert.equal(formatTitleCase('  giulia   MARIA '), 'Giulia Maria');
    assert.equal(formatRoleLabel('ORACLE_ADMIN'), 'ORACLE');
    assert.equal(formatRoleLabel('REPRESENTATIVE'), 'RAPPRESENTANTE');
    assert.equal(formatRoleLabel('STUDENT'), 'STUDENT');
    assert.equal(formatRoleLabel('CUSTOM'), 'CUSTOM');

    const user = { firstName: 'giulia', lastName: 'lorusso', email: 'g.lorusso@studenti.poliba.it' };
    assert.equal(formatUserDisplayName(user), 'Giulia Lorusso');
    assert.equal(getUserInitials(user), 'GL');

    assert.equal(formatUserDisplayName({ email: 'mario.rossi@poliba.it' }), 'mario.rossi');
    assert.equal(formatUserDisplayName(null, 'Profilo'), 'Profilo');
    assert.equal(getUserInitials({ email: 'mario.rossi@poliba.it' }), 'M');
    assert.equal(getUserInitials(null), 'U');
  });
});
