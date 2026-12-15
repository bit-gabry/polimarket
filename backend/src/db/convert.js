// Conversions between JS / Ethers.js values and the column formats of the schema.
import { OUTCOMES } from '../domain/market.js';

const ADDRESS_RE = /^0x[0-9a-f]{40}$/;
const BYTES32_RE = /^0x[0-9a-f]{64}$/;

/** Lowercase 0x address (eth_address domain). */
export function toAddress(value) {
  const address = String(value).toLowerCase();
  if (!ADDRESS_RE.test(address)) throw new TypeError(`Invalid address: ${value}`);
  return address;
}

/** Lowercase 0x 32-byte hex (bytes32_hex domain: tx hashes, metadata hashes). */
export function toBytes32(value) {
  const hex = String(value).toLowerCase();
  if (!BYTES32_RE.test(hex)) throw new TypeError(`Invalid bytes32 value: ${value}`);
  return hex;
}

/** Wei amount as decimal string (wei_amount domain). Accepts bigint, integer or string. */
export function toWei(value) {
  const amount = BigInt(value);
  if (amount < 0n) throw new RangeError(`Negative Wei amount: ${value}`);
  return amount.toString();
}

/**
 * Timestamp for TIMESTAMPTZ columns. bigint/number values are Unix seconds
 * (block.timestamp, contract deadlines); strings and Dates are passed to Date.
 */
export function toDate(value) {
  if (value instanceof Date) return value;
  if (typeof value === 'bigint' || typeof value === 'number') return new Date(Number(value) * 1000);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new TypeError(`Invalid date: ${value}`);
  return date;
}

/** CampusMarket.Outcome (0 = IN_FAVOR, 1 = AGAINST) or its name. */
export function toOutcome(value) {
  if (OUTCOMES.includes(value)) return value;
  const outcome = OUTCOMES[Number(value)];
  if (!outcome) throw new TypeError(`Invalid outcome: ${value}`);
  return outcome;
}

/** Postgres error helpers, to map constraint violations to HTTP errors. */
export const isUniqueViolation = (err) => err?.code === '23505';
export const isForeignKeyViolation = (err) => err?.code === '23503';
export const isCheckViolation = (err) => err?.code === '23514';
