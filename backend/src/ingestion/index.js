// Ingestion process entry point:  npm run ingestion
//
// Environment (.env):
//   DATABASE_URL      PostgreSQL connection string
//   RPC_URL           JSON-RPC endpoint (http://localhost:8545 for Hardhat)
//   FACTORY_ADDRESS   deployed MarketFactory
//   START_BLOCK       MarketFactory deployment block (default 0)
//   DEPLOYMENT_FILE   alternative to the two above: JSON written by
//                     blockchain/scripts/deploy.js (used by docker-compose)
//   CONFIRMATIONS     0 = 'finalized' tag (Sepolia), N > 0 = tip - N (Hardhat)
//   RANGE_SIZE        blocks per SQL transaction (default 2000)
//   POLL_INTERVAL_MS  pause between passes (default 12000, one Sepolia slot)
//   REDIS_URL         Redis for the Keeper job queue (default redis://localhost:6379)
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import * as repo from '../repositories/index.js';
import { EthersChainAdapter } from './adapter/EthersChainAdapter.js';
import { CAMPUS_MARKET_ABI, MARKET_FACTORY_ABI } from './adapter/abis.js';
import { startIngestion } from './catchUp.js';
import { QUEUE_NAME } from '../keeper/jobs.js';
import { IngestionEvents } from './observer.js';
import {
  createKeeperListener,
  createOddsListener,
  createPubSubListener,
  rebuildOddsCache,
} from './postCommit.js';

const env = (name, fallback) => {
  const value = process.env[name] ?? fallback;
  if (value === undefined) throw new Error(`Missing environment variable ${name}`);
  return value;
};

const rangeSize = Number(env('RANGE_SIZE', 2000));

// FACTORY_ADDRESS and START_BLOCK win over the deployment file
const deployment = process.env.DEPLOYMENT_FILE
  ? JSON.parse(readFileSync(process.env.DEPLOYMENT_FILE, 'utf8'))
  : {};

const redis = new IORedis(env('REDIS_URL', 'redis://localhost:6379'), { maxRetriesPerRequest: null });
const keeperQueue = new Queue(QUEUE_NAME, { connection: redis });

// Observer: the catch-up loop notifies, the listeners react (in this order)
const events = new IngestionEvents();
events.onCommitted(createPubSubListener({ repo, redis }));
events.onCommitted(createOddsListener({ repo, redis }));
events.onCommitted(createKeeperListener({ queue: keeperQueue }));

// Redis is only a cache: rebuild it from PostgreSQL before ingesting
const rebuilt = await rebuildOddsCache({ repo, redis });
console.info(`[ingestion] odds cache rebuilt for ${rebuilt} markets`);

const adapter = new EthersChainAdapter({
  rpcUrl: env('RPC_URL', 'http://localhost:8545'),
  factoryAddress: env('FACTORY_ADDRESS', deployment.marketFactory),
  factoryAbi: MARKET_FACTORY_ABI,
  marketAbi: CAMPUS_MARKET_ABI,
  confirmations: Number(env('CONFIRMATIONS', 0)),
  batchSize: rangeSize,
});

const ingestion = startIngestion({
  adapter,
  repo,
  startBlock: Number(env('START_BLOCK', deployment.deployBlock ?? 0)),
  rangeSize,
  pollIntervalMs: Number(env('POLL_INTERVAL_MS', 12_000)),
  onCommitted: (applied, range) => events.notify(applied, range),
});

async function shutdown(signal) {
  console.info(`[ingestion] ${signal} received, stopping`);
  await ingestion.stop();
  await keeperQueue.close();
  await redis.quit();
  await repo.closePool();
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
