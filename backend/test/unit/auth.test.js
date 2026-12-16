// Password hashing and session tokens (src/auth).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'unit-test-secret-of-at-least-32-characters!';
const { hashPassword, verifyPassword } = await import('../../src/auth/password.js');
const { bearerToken, optionalUserId, signUserToken, verifyUserToken } = await import('../../src/auth/tokens.js');

test('passwords: salted scrypt hash, verified in constant time', () => {
  const stored = hashPassword('12345678');
  assert.match(stored, /^[0-9a-f]{32}:[0-9a-f]{128}$/);
  assert.notEqual(hashPassword('12345678'), stored, 'random salt');
  assert.ok(verifyPassword('12345678', stored));
  assert.equal(verifyPassword('12345679', stored), false);
  assert.equal(verifyPassword('12345678', 'not-a-hash'), false);
  assert.equal(verifyPassword('12345678', `${stored.split(':')[0]}:abcd`), false);
});

test('tokens: id, email, role and wallet, valid 24 hours', () => {
  const token = signUserToken({ id: 7, email: 'a@poliba.it', role: 'STUDENT', firstName: 'not in the token' });
  const payload = verifyUserToken(token);
  assert.deepEqual(
    { id: payload.id, email: payload.email, role: payload.role, walletAddress: payload.walletAddress },
    { id: 7, email: 'a@poliba.it', role: 'STUDENT', walletAddress: null },
  );
  assert.equal(payload.firstName, undefined);
  assert.equal(payload.exp - payload.iat, 24 * 3600);
  assert.throws(() => verifyUserToken(jwt.sign({ id: 7 }, 'another-secret-of-at-least-32-chars!!')));
});

test('bearer header parsing and optional user id', () => {
  const token = signUserToken({ id: 3, email: 'b@poliba.it', role: 'ORACLE_ADMIN' });
  assert.equal(bearerToken(`Bearer ${token}`), token);
  for (const bad of [undefined, '', 'Basic abc', `bearer ${token}`]) assert.equal(bearerToken(bad), null);
  assert.equal(optionalUserId(`Bearer ${token}`), 3);
  assert.equal(optionalUserId('Bearer not.a.token'), null);
  assert.equal(optionalUserId(undefined), null);
});
