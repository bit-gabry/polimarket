import Redis from 'ioredis';
import { DEFAULT_REDIS_URL } from '../config/constants.js';

/**
 * New ioredis connection, configured from REDIS_URL. It connects on the first
 * command (lazyConnect), like the pg pool.
 *
 * Use a dedicated connection for:
 * - Pub/Sub subscribers: once subscribed, a connection can only (un)subscribe;
 * - BullMQ queues and workers: they need `{ maxRetriesPerRequest: null }`.
 *
 * @param {string} [url]
 * @param {import('ioredis').RedisOptions} [options]
 * @returns {Redis}
 */
export function createRedis(url = process.env.REDIS_URL ?? DEFAULT_REDIS_URL, options = {}) {
  const client = new Redis(url, { lazyConnect: true, ...options });
  // ioredis retries forever: log each distinct error once, not every retry
  let lastError = null;
  client.on('error', (err) => {
    if (err.message === lastError) return;
    lastError = err.message;
    console.error(`[redis] ${err.message}`);
  });
  client.on('ready', () => {
    lastError = null;
  });
  return client;
}

let shared = null;

/** Shared connection for commands (odds cache, publish, nonces). */
export function getRedis() {
  shared ??= createRedis();
  return shared;
}

/** Closes the shared connection (graceful shutdown, end of tests). */
export async function closeRedis() {
  if (!shared) return;
  const client = shared;
  shared = null;
  await client.quit();
}
