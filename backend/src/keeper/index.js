// Keeper worker entry point:  npm run keeper
//
// Environment (.env):
//   DATABASE_URL        PostgreSQL (startup recovery of the jobs)
//   REDIS_URL           Redis used by BullMQ (default redis://localhost:6379)
//   RPC_URL             JSON-RPC endpoint
//   KEEPER_PRIVATE_KEY  gas-only wallet: it can only call closeMarket() and
//                       cancelMarketDueToTimeout(), it never holds staked funds.
//                       Keep it in .env, which must stay in .gitignore.
import 'dotenv/config';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { Contract, JsonRpcProvider, Wallet, formatEther, parseEther } from 'ethers';
import * as repo from '../repositories/index.js';
import { CAMPUS_MARKET_ABI } from '../ingestion/adapter/abis.js';
import { QUEUE_NAME, recoverJobs } from './jobs.js';
import { createProcessor } from './processor.js';

const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
};

// cacheTimeout -1: ethers caches identical calls for 250 ms, so two jobs due
// together would read the same pending nonce and the second send would fail
const provider = new JsonRpcProvider(process.env.RPC_URL ?? 'http://localhost:8545', undefined, { cacheTimeout: -1 });
const wallet = new Wallet(required('KEEPER_PRIVATE_KEY'), provider);

// BullMQ workers need maxRetriesPerRequest: null
const connection = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null });
const queue = new Queue(QUEUE_NAME, { connection });

const balance = await provider.getBalance(wallet.address);
console.info(`[keeper] wallet ${wallet.address}, balance ${formatEther(balance)} ETH`);
if (balance < parseEther('0.01')) console.warn('[keeper] low balance: the Keeper cannot pay gas');

const recovered = await recoverJobs(queue, repo);
console.info(`[keeper] jobs checked for ${recovered} active markets`);

// concurrency 1: one transaction at a time, so nonces never collide
const worker = new Worker(
  QUEUE_NAME,
  createProcessor({ getMarket: (address) => new Contract(address, CAMPUS_MARKET_ABI, wallet) }),
  { connection, concurrency: 1 },
);
worker.on('failed', (job, err) =>
  console.error(`[keeper] ${job?.name} ${job?.id} failed (attempt ${job?.attemptsMade}):`, err.shortMessage ?? err.message),
);

async function shutdown(signal) {
  console.info(`[keeper] ${signal} received, stopping`);
  await worker.close();
  await queue.close();
  await connection.quit();
  await repo.closePool();
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
