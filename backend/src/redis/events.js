// Pub/Sub channel `market-events` (see backend/db/REDIS.md).
// Publisher: the ingestion engine, only after the SQL commit.
// Subscribers: the API gateways, which forward each message to Socket.io.
// Pub/Sub is at-most-once: a client that reconnects reloads via REST.
import { toAddress, toBytes32, toOutcome } from '../db/convert.js';
import { createRedis, getRedis } from './client.js';
import { MARKET_EVENTS_CHANNEL, socketRoom, toMarketId } from './keys.js';
import { normalizeOdds } from './odds.js';
import { MARKET_STATES } from '../domain/market.js';

/**
 * @typedef {'stake:confirmed' | 'odds:updated' | 'oracle:attested' | 'oracle:cancelVoted' | 'market:stateChanged'} MarketEventType
 *
 * @typedef {object} MarketEvent         JSON envelope of every message
 * @property {MarketEventType} type      also the Socket.io event name
 * @property {string} marketId           markets.id
 * @property {number} blockNumber
 * @property {string} txHash             lowercase 0x hex
 * @property {object} data               payload, depends on type (see DATA below)
 */

export { MARKET_STATES };

function toBlockNumber(value) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) throw new TypeError(`Invalid blockNumber: ${value}`);
  return n;
}

function toWeiString(value, field) {
  const text = String(value);
  if (!/^\d+$/.test(text)) throw new TypeError(`Invalid ${field}: ${value}`);
  return BigInt(text).toString();
}

// Validates and normalizes the data of each event type.
const DATA = {
  'stake:confirmed': (d) => ({
    userAddress: toAddress(d.userAddress),
    outcome: toOutcome(d.outcome),
    amount: toWeiString(d.amount, 'amount'),
  }),

  'odds:updated': (d) => normalizeOdds(d),

  'oracle:attested': (d) => {
    if (typeof d.isAboveThreshold !== 'boolean') throw new TypeError('isAboveThreshold must be a boolean');
    const count = Number(d.attestationCount);
    if (!Number.isInteger(count) || count < 1 || count > 3) {
      throw new RangeError(`Invalid attestationCount: ${d.attestationCount}`);
    }
    return { oracleAddress: toAddress(d.oracleAddress), isAboveThreshold: d.isAboveThreshold, attestationCount: count };
  },

  'oracle:cancelVoted': (d) => {
    const count = Number(d.cancelVoteCount);
    if (!Number.isInteger(count) || count < 1 || count > 3) {
      throw new RangeError(`Invalid cancelVoteCount: ${d.cancelVoteCount}`);
    }
    return { oracleAddress: toAddress(d.oracleAddress), cancelVoteCount: count };
  },

  'market:stateChanged': (d) => {
    if (!MARKET_STATES.includes(d.state)) throw new TypeError(`Invalid state: ${d.state}`);
    const data = { state: d.state };
    if (d.state === 'RESOLVED') data.winningOutcome = toOutcome(d.winningOutcome);
    if (d.state === 'CANCELLED') {
      if (typeof d.cancelReason !== 'string') throw new TypeError('cancelReason must be a string');
      data.cancelReason = d.cancelReason;
    }
    return data;
  },
};

export const MARKET_EVENT_TYPES = Object.freeze(Object.keys(DATA));

/**
 * Builds a validated envelope.
 * @param {MarketEventType} type
 * @param {{ marketId: number | string, blockNumber: number | bigint, txHash: string }} source
 *   e.g. { marketId: applied.marketId, ...applied.event }
 * @param {object} data
 * @returns {MarketEvent}
 */
export function createMarketEvent(type, { marketId, blockNumber, txHash }, data) {
  const normalize = DATA[type];
  if (!normalize) throw new TypeError(`Unknown market event type: ${type}`);
  if (!data || typeof data !== 'object') throw new TypeError('data must be an object');
  return {
    type,
    marketId: toMarketId(marketId),
    blockNumber: toBlockNumber(blockNumber),
    txHash: toBytes32(txHash),
    data: normalize(data),
  };
}

/**
 * Parses and validates a received message. Throws on invalid JSON or envelope.
 * @param {string} message
 * @returns {MarketEvent}
 */
export function parseMarketEvent(message) {
  const event = JSON.parse(message);
  if (!event || typeof event !== 'object') throw new TypeError('Message is not an object');
  return createMarketEvent(event.type, event, event.data);
}

/**
 * Publishes a message (ingestion engine, after the SQL commit).
 * @param {MarketEvent} event e.g. the result of createMarketEvent
 * @param {{ redis?: import('ioredis').Redis, channel?: string }} [options]
 * @returns {Promise<number>} number of subscribers that received it
 */
export async function publishMarketEvent(event, { redis = getRedis(), channel = MARKET_EVENTS_CHANNEL } = {}) {
  const valid = createMarketEvent(event.type, event, event.data);
  return redis.publish(channel, JSON.stringify(valid));
}

const logError = (err, message) => console.error(`[market-events] ${err.message}`, message ?? '');

/**
 * Subscribes to market-events. Invalid messages and handler errors go to
 * onError and never stop the subscription; ioredis re-subscribes by itself
 * after a reconnection.
 *
 * @param {(event: MarketEvent) => void | Promise<void>} handler
 * @param {{ subscriber?: import('ioredis').Redis, channel?: string,
 *           onError?: (err: Error, message?: string) => void }} [options]
 *   subscriber: a dedicated connection; by default a new one is created and
 *   closed by unsubscribe()
 * @returns {Promise<() => Promise<void>>} unsubscribe
 */
export async function subscribeMarketEvents(
  handler,
  { subscriber, channel = MARKET_EVENTS_CHANNEL, onError = logError } = {},
) {
  const ownConnection = !subscriber;
  const sub = subscriber ?? createRedis();

  const onMessage = async (from, message) => {
    if (from !== channel) return;
    let event;
    try {
      event = parseMarketEvent(message);
    } catch (err) {
      onError(err, message);
      return;
    }
    try {
      await handler(event);
    } catch (err) {
      onError(err, message);
    }
  };

  sub.on('message', onMessage);
  try {
    await sub.subscribe(channel);
  } catch (err) {
    sub.off('message', onMessage);
    if (ownConnection) sub.disconnect();
    throw err;
  }

  return async function unsubscribe() {
    sub.off('message', onMessage);
    if (ownConnection) await sub.quit();
    else await sub.unsubscribe(channel);
  };
}

/**
 * Handler that forwards each message to the Socket.io room of its market:
 * clients receive `type` as event name and `data` as payload, plus the
 * marketId, txHash and blockNumber of the envelope (to link and deduplicate).
 *
 * stake:confirmed is also broadcast to every client as `activity:stake`, for
 * the live ticker that lists the stakes of all markets.
 *
 * Every event is also broadcast to every client as `market:event`, with its
 * `type` in the payload: pages that show many markets (catalogue, profile,
 * oracle portal) use it to reload their data without joining every room.
 *
 *   await subscribeMarketEvents(forwardToSocketIo(io));
 *   // client: socket.emit('join', marketId) -> server: socket.join(socketRoom(marketId))
 *
 * @param {{ to: (room: string) => { emit: (event: string, data: object) => void },
 *           emit: (event: string, data: object) => void }} io
 */
export function forwardToSocketIo(io) {
  return (event) => {
    const { marketId, txHash, blockNumber } = event;
    const payload = { ...event.data, marketId, txHash, blockNumber };
    io.to(socketRoom(marketId)).emit(event.type, payload);
    if (event.type === 'stake:confirmed') io.emit('activity:stake', payload);
    io.emit('market:event', { type: event.type, ...payload });
  };
}
