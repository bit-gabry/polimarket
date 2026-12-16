// Defaults shared by every backend process.

/** sync_state key of the ingestion stream that reads MarketFactory and CampusMarket logs. */
export const INGESTION_STREAM = 'campus-markets';

/** JSON-RPC endpoint of the local Hardhat node. */
export const DEFAULT_RPC_URL = 'http://localhost:8545';

/** Local Redis (odds cache, Pub/Sub, BullMQ). */
export const DEFAULT_REDIS_URL = 'redis://localhost:6379';
