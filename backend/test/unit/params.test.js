// Request parameter parsing (src/http/params.js) and HTTP errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  idParam,
  intParam,
  isEthAddress,
  parseCategory,
  parseStateFilter,
  parseTimestamp,
  trimmedText,
} from '../../src/http/params.js';
import { HttpError, badRequest, conflict, forbidden, notFound, unauthorized } from '../../src/http/errors.js';

const rejects400 = (fn, message) =>
  assert.throws(fn, (err) => err instanceof HttpError && err.status === 400 && err.message === message);

test('intParam: fallback, bounds, integers only', () => {
  assert.equal(intParam(undefined, 20), 20);
  assert.equal(intParam('', 20), 20);
  assert.equal(intParam('0', 20), 0);
  assert.equal(intParam('100', 20, 100), 100);
  for (const bad of ['101', '-1', '1.5', 'abc', ['1', '2']]) assert.equal(intParam(bad, 20, 100), null, String(bad));
});

test('idParam: positive integers only', () => {
  assert.equal(idParam('7'), 7);
  for (const bad of ['0', '-3', '1.5', 'abc', '']) assert.equal(idParam(bad), null, bad);
});

test('parseTimestamp: ISO strings and Unix seconds', () => {
  assert.equal(parseTimestamp('2026-12-31T23:00:00Z').toISOString(), '2026-12-31T23:00:00.000Z');
  assert.equal(parseTimestamp(1_800_000_000).getTime(), 1_800_000_000_000);
  for (const bad of ['tomorrow', '', '   ', null, undefined, Infinity, {}]) assert.equal(parseTimestamp(bad), null);
});

test('trimmedText and isEthAddress', () => {
  assert.equal(trimmedText('  a b  '), 'a b');
  assert.equal(trimmedText(42), '');
  assert.ok(isEthAddress('0x' + 'aB'.repeat(20)));
  for (const bad of ['0x123', '0x' + 'g'.repeat(40), 42, null]) assert.equal(isEthAddress(bad), false);
});

test('parseStateFilter: comma list of market states, 400 otherwise', () => {
  assert.equal(parseStateFilter(undefined), undefined);
  assert.equal(parseStateFilter(''), undefined);
  assert.deepEqual(parseStateFilter('OPEN, PENDING'), ['OPEN', 'PENDING']);
  assert.deepEqual(parseStateFilter(['OPEN', 'RESOLVED']), ['OPEN', 'RESOLVED']);
  rejects400(() => parseStateFilter('FOO'), 'Invalid state filter');
  rejects400(() => parseStateFilter('OPEN,open'), 'Invalid state filter');
});

test('parseCategory: known categories, 400 otherwise', () => {
  assert.equal(parseCategory('mensa'), 'mensa');
  for (const bad of ['cucina', '', 42, ['mensa']]) {
    rejects400(() => parseCategory(bad), 'category must be one of: studio, mensa, trasporti, residenze, biblioteca, eventi');
  }
});

test('error helpers carry the status', () => {
  const statuses = [badRequest, unauthorized, forbidden, notFound, conflict].map((make) => make('x').status);
  assert.deepEqual(statuses, [400, 401, 403, 404, 409]);
  assert.equal(notFound('Market not found').message, 'Market not found');
});
