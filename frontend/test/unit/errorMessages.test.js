import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatAppError } from '../../src/utils/errorMessages.js';

describe('formatAppError', () => {
  it('returns fallback for null or undefined errors', () => {
    assert.equal(formatAppError(null), 'Operazione non riuscita. Riprova.');
    assert.equal(formatAppError(undefined, 'Custom fallback'), 'Custom fallback');
  });

  it('normalizes wallet rejection errors (EIP-1193 4001 and ethers ACTION_REJECTED)', () => {
    assert.equal(formatAppError({ code: 4001 }), 'Operazione annullata dal wallet.');
    assert.equal(formatAppError({ code: 'ACTION_REJECTED' }), 'Operazione annullata dal wallet.');
    assert.equal(
      formatAppError({ info: { error: { code: 4001 } } }),
      'Operazione annullata dal wallet.'
    );
    assert.equal(
      formatAppError(new Error('User denied transaction signature.')),
      'Operazione annullata dal wallet.'
    );
  });

  it('normalizes RPC, balance, nonce, and network errors', () => {
    assert.equal(
      formatAppError({ code: 'INSUFFICIENT_FUNDS' }),
      'Saldo ETH insufficiente nel wallet per completare l’operazione.'
    );
    assert.match(
      formatAppError(new Error('nonce too high')),
      /Nonce del wallet non allineato/
    );
    assert.equal(
      formatAppError({ code: 'NONCE_EXPIRED' }),
      'Transazione non sincronizzata con il wallet. Riprova.'
    );
    assert.equal(
      formatAppError({ code: 'NETWORK_ERROR' }),
      'Impossibile comunicare con il server o con il nodo blockchain.'
    );
    assert.equal(
      formatAppError(new Error('Failed to fetch')),
      'Impossibile comunicare con il server o con il nodo blockchain.'
    );
  });

  it('maps smart contract revert reasons to friendly Italian messages', () => {
    assert.equal(
      formatAppError({ reason: 'execution reverted: "Creator cannot stake"' }),
      'Il creatore del mercato non può effettuare puntate.'
    );
    assert.equal(
      formatAppError({ revert: { args: ['Not a whitelisted representative'] } }),
      'Questo wallet non è abilitato come rappresentante on-chain.'
    );
    assert.equal(
      formatAppError({ info: { error: { data: { message: 'VM Exception while processing transaction: reverted with reason string \'Already claimed\'' } } } }),
      'Hai già riscosso l’importo spettante per questo mercato.'
    );
  });

  it('extracts structured API payloads and strips ethers error dumps', () => {
    assert.equal(
      formatAppError({ data: { error: 'Email già registrata' } }),
      'Email già registrata'
    );
    assert.equal(
      formatAppError({ data: JSON.stringify({ errors: [{ message: 'Campo non valido' }] }) }),
      'Campo non valido'
    );
    assert.equal(
      formatAppError(new Error('Custom revert reason (action="estimateGas", info={...})')),
      'Custom revert reason'
    );
  });

  it('falls back to HTTP status map when message is generic', () => {
    assert.equal(
      formatAppError({ status: 403, message: 'Request failed with status 403' }),
      'Non hai i permessi per eseguire questa operazione.'
    );
    assert.equal(
      formatAppError({ status: 409 }),
      'Operazione non consentita: conflitto con lo stato attuale.'
    );
  });
});
