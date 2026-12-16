// Parsing of request parameters (query string, path, JSON body fields).
// Every function returns null for an invalid value, so the caller decides the
// error message; parseStateFilter throws the 400 itself.
import { isMarketState } from '../domain/market.js';
import { MARKET_CATEGORIES, isMarketCategory } from '../domain/categories.js';
import { badRequest } from './errors.js';

const ETH_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

/**
 * Non-negative integer, e.g. ?limit=20. Missing or empty -> fallback.
 * @returns {number | null} null if not an integer in [0, max]
 */
export function intParam(value, fallback, max = Number.MAX_SAFE_INTEGER) {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : null;
}

/**
 * Positive integer id from a path parameter, e.g. /markets/:id.
 * @returns {number | null}
 */
export function idParam(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * ISO 8601 string or Unix seconds -> Date.
 * @returns {Date | null}
 */
export function parseTimestamp(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? new Date(value * 1000) : null;
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Trimmed string; '' for anything that is not a string. */
export const trimmedText = (value) => (typeof value === 'string' ? value.trim() : '');

/** 0x followed by 40 hex digits (any case). */
export const isEthAddress = (value) => typeof value === 'string' && ETH_ADDRESS_RE.test(value);

/**
 * ?state=OPEN,PENDING -> ['OPEN', 'PENDING']; missing -> undefined.
 * Throws 400 if a value is not a market state.
 * @returns {string[] | undefined}
 */
export function parseStateFilter(value) {
  if (!value) return undefined;
  const states = String(value)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (states.some((s) => !isMarketState(s))) throw badRequest('Invalid state filter');
  return states;
}

/**
 * Market category (query filter or proposal field). Throws 400 if it is not
 * one of MARKET_CATEGORIES.
 * @returns {string}
 */
export function parseCategory(value) {
  if (!isMarketCategory(value)) throw badRequest(`category must be one of: ${MARKET_CATEGORIES.join(', ')}`);
  return value;
}
