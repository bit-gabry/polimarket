import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatAppError } from '../../src/utils/errorMessages.js';

describe('formatAppError', () => {
  it('returns fallback for null or undefined errors', () => {
    assert.equal(formatAppError(null), 'Operation failed. Please try again.');
    assert.equal(formatAppError(undefined, 'Custom fallback'), 'Custom fallback');
  });

  it('normalizes wallet rejection errors (EIP-1193 4001 and ethers ACTION_REJECTED)', () => {
    assert.equal(formatAppError({ code: 4001 }), 'Operation cancelled from the wallet.');
    assert.equal(formatAppError({ code: 'ACTION_REJECTED' }), 'Operation cancelled from the wallet.');
    assert.equal(
      formatAppError({ info: { error: { code: 4001 } } }),
      'Operation cancelled from the wallet.'
    );
    assert.equal(
      formatAppError(new Error('User denied transaction signature.')),
      'Operation cancelled from the wallet.'
    );
  });

  it('normalizes RPC, balance, nonce, and network errors', () => {
    assert.equal(
      formatAppError({ code: 'INSUFFICIENT_FUNDS' }),
      'Insufficient ETH balance in the wallet to complete the operation.'
    );
    assert.match(
      formatAppError(new Error('nonce too high')),
      /Wallet nonce out of sync/
    );
    assert.equal(
      formatAppError({ code: 'NONCE_EXPIRED' }),
      'Transaction out of sync with the wallet. Try again.'
    );
    assert.equal(
      formatAppError({ code: 'NETWORK_ERROR' }),
      'Unable to communicate with the server or the blockchain node.'
    );
    assert.equal(
      formatAppError(new Error('Failed to fetch')),
      'Unable to communicate with the server or the blockchain node.'
    );
  });

  it('maps smart contract revert reasons to friendly English messages', () => {
    assert.equal(
      formatAppError({ reason: 'execution reverted: "Creator cannot stake"' }),
      'The market creator cannot place bets.'
    );
    assert.equal(
      formatAppError({ revert: { args: ['Not a whitelisted representative'] } }),
      'This wallet is not enabled as an on-chain representative.'
    );
    assert.equal(
      formatAppError({ info: { error: { data: { message: 'VM Exception while processing transaction: reverted with reason string \'Already claimed\'' } } } }),
      'You have already claimed the amount due for this market.'
    );
  });

  it('extracts structured API payloads and strips ethers error dumps', () => {
    assert.equal(
      formatAppError({ data: { error: 'Email already registered' } }),
      'Email already registered'
    );
    assert.equal(
      formatAppError({ data: JSON.stringify({ errors: [{ message: 'Invalid field' }] }) }),
      'Invalid field'
    );
    assert.equal(
      formatAppError(new Error('Custom revert reason (action="estimateGas", info={...})')),
      'Custom revert reason'
    );
  });

  it('falls back to HTTP status map when message is generic', () => {
    assert.equal(
      formatAppError({ status: 403, message: 'Request failed with status 403' }),
      'You do not have permission to perform this operation.'
    );
    assert.equal(
      formatAppError({ status: 409 }),
      'Operation not allowed: conflict with the current state.'
    );
  });
});
