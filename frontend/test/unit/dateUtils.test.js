import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseTimestamp,
  formatDate,
  formatTimeRemaining,
  isPast,
  toLocalDateTimeInput,
  formatLocalDateTime,
} from '../../src/utils/dateUtils.js';

describe('dateUtils', () => {
  it('parses Unix seconds, milliseconds, and ISO strings', () => {
    const secDate = parseTimestamp(1700000000);
    assert.equal(secDate.getTime(), 1700000000 * 1000);

    const msDate = parseTimestamp(1700000000000);
    assert.equal(msDate.getTime(), 1700000000000);

    const isoDate = parseTimestamp('2026-06-15T12:30:00.000Z');
    assert.equal(isoDate.toISOString(), '2026-06-15T12:30:00.000Z');

    assert.equal(parseTimestamp(null), null);
    assert.equal(parseTimestamp('not-a-date'), null);
  });

  it('formats valid dates and returns N/A for invalid inputs', () => {
    assert.equal(formatDate(null), 'N/A');
    assert.equal(formatDate('invalid'), 'N/A');
    assert.notEqual(formatDate(1700000000), 'N/A');
  });

  it('computes countdown strings deterministically relative to `now`', () => {
    const now = 1_700_000_000_000;
    assert.equal(formatTimeRemaining(null, now), 'Ended');
    assert.equal(formatTimeRemaining(now - 1000, now), 'Closed');
    assert.equal(
      formatTimeRemaining(now + (2 * 86400 + 3 * 3600) * 1000, now),
      '2d 3h left'
    );
    assert.equal(
      formatTimeRemaining(now + (4 * 3600 + 15 * 60) * 1000, now),
      '4h 15m left'
    );
    assert.equal(formatTimeRemaining(now + 12 * 60 * 1000, now), '12m left');
  });

  it('checks past timestamps and formats local datetime inputs', () => {
    const now = 1_700_000_000_000;
    assert.equal(isPast(now - 1, now), true);
    assert.equal(isPast(now, now), true);
    assert.equal(isPast(now + 1, now), false);
    assert.equal(isPast(null, now), false);

    assert.match(toLocalDateTimeInput(7, now), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    assert.equal(formatLocalDateTime(''), '—');
  });
});
