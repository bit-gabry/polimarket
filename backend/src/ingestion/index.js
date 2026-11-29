// Ingestion process entry point:  npm run ingestion
//
// Environment (.env):
//   DATABASE_URL      PostgreSQL connection string
//   RPC_URL           JSON-RPC endpoint (http://localhost:8545 for Hardhat)
//   FACTORY_ADDRESS   deployed MarketFactory
//   START_BLOCK       MarketFactory deployment block (default 0)
//   CONFIRMATIONS     0 = 'finalized' tag (Sepolia), N > 0 = tip - N (Hardhat)
//   RANGE_SIZE        blocks per SQL transaction (default 2000)
//   POLL_INTERVAL_MS  pause between passes (default 12000, one Sepolia slot)
import 'dotenv/config';
import * as repo from '../repositories/index.js';
import { EthersChainAdapter } from './adapter/EthersChainAdapter.js';
import { CAMPUS_MARKET_ABI, MARKET_FACTORY_ABI } from './adapter/abis.js';
import { startIngestion } from './catchUp.js';

const env = (name, fallback) => {
  const value = process.env[name] ?? fallback;
  if (value === undefined) throw new Error(`Missing environment variable ${name}`);
  return value;
};

const rangeSize = Number(env('RANGE_SIZE', 2000));

const adapter = new EthersChainAdapter({
  rpcUrl: env('RPC_URL', 'http://localhost:8545'),
  factoryAddress: env('FACTORY_ADDRESS'),
  factoryAbi: MARKET_FACTORY_ABI,
  marketAbi: CAMPUS_MARKET_ABI,
  confirmations: Number(env('CONFIRMATIONS', 0)),
  batchSize: rangeSize,
});

const ingestion = startIngestion({
  adapter,
  repo,
  startBlock: Number(env('START_BLOCK', 0)),
  rangeSize,
  pollIntervalMs: Number(env('POLL_INTERVAL_MS', 12_000)),
  // Post-commit pipeline (Redis odds, Pub/Sub, BullMQ jobs): next task.
  async onCommitted(applied) {
    const changed = applied.filter((a) => a.applied);
    if (changed.length > 0) console.info(`[ingestion] ${changed.length} new events stored`);
  },
});

async function shutdown(signal) {
  console.info(`[ingestion] ${signal} received, stopping`);
  await ingestion.stop();
  await repo.closePool();
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
