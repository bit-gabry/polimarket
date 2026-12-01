// Key and channel names of backend/db/REDIS.md. Build them only here, so a
// typo (or an undefined id) cannot create a key nobody reads.

/** Pub/Sub channel of the market events (Ingestion engine -> API gateways). */
export const MARKET_EVENTS_CHANNEL = 'market-events';

/** BullMQ queue of the Keeper jobs (stored by BullMQ under bull:keeper:*). */
export const KEEPER_QUEUE = 'keeper';

/** SIWE nonce lifetime, in seconds. */
export const SIWE_NONCE_TTL = 300;

/**
 * markets.id as a string. Accepts a positive integer or a decimal string.
 * @returns {string}
 */
export function toMarketId(value) {
  const id = String(value);
  if (!/^[1-9]\d*$/.test(id)) throw new TypeError(`Invalid market id: ${value}`);
  return id;
}

/** `market:{id}:odds` */
export const oddsKey = (marketId) => `market:${toMarketId(marketId)}:odds`;

/** `siwe:nonce:{nonce}` */
export function siweNonceKey(nonce) {
  if (!/^[a-zA-Z0-9]{8,}$/.test(String(nonce))) throw new TypeError(`Invalid SIWE nonce: ${nonce}`);
  return `siwe:nonce:${nonce}`;
}

/** Socket.io room of a market: `market:{id}`. */
export const socketRoom = (marketId) => `market:${toMarketId(marketId)}`;
