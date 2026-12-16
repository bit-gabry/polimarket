// Shared vocabulary (src/domain) and the proposal metadata hash.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MARKET_STATES, OUTCOMES, isMarketState } from '../../src/domain/market.js';
import { DEFAULT_CATEGORY, MARKET_CATEGORIES, isMarketCategory } from '../../src/domain/categories.js';
import { proposalMetadataHash } from '../../src/domain/proposal.js';
import { DEPARTMENTS, USER_ROLES } from '../../src/domain/users.js';
import { toOutcome } from '../../src/db/convert.js';

test('states and outcomes follow the order of the Solidity enums', () => {
  assert.deepEqual(MARKET_STATES, ['OPEN', 'PENDING', 'RESOLVED', 'CANCELLED']);
  assert.deepEqual(OUTCOMES, ['IN_FAVOR', 'AGAINST']);
  assert.ok(isMarketState('PENDING'));
  assert.equal(isMarketState('open'), false);
  assert.deepEqual([toOutcome(0), toOutcome(1n), toOutcome('AGAINST')], ['IN_FAVOR', 'AGAINST', 'AGAINST']);
});

test('roles and departments (user_role enum, users_department CHECK)', () => {
  assert.deepEqual(USER_ROLES, ['STUDENT', 'REPRESENTATIVE', 'ORACLE_ADMIN']);
  assert.deepEqual(DEPARTMENTS, ['DEI', 'DMMM', 'DIF', 'DICATECH', 'ARCOD']);
});

test('categories', () => {
  assert.ok(MARKET_CATEGORIES.includes(DEFAULT_CATEGORY));
  assert.ok(isMarketCategory('trasporti'));
  assert.equal(isMarketCategory('Trasporti'), false);
});

test('metadata hash: Keccak-256 of the canonical JSON, as the frontend computes it', () => {
  const expected = '0xcfc7df3af4e9cb46606e01b51ad5ccf7f3f9c41bdcbe4dd99c1b7a62c655325f';
  assert.equal(proposalMetadataHash({ title: 'Aula studio aperta', description: 'Fino a mezzanotte', targetThreshold: 7000 }), expected);
  // texts are trimmed and the threshold is a number
  assert.equal(proposalMetadataHash({ title: '  Aula studio aperta ', description: 'Fino a mezzanotte\n', targetThreshold: '7000' }), expected);
  assert.notEqual(proposalMetadataHash({ title: 'Aula studio aperta', description: 'Fino a mezzanotte', targetThreshold: 7001 }), expected);
});
