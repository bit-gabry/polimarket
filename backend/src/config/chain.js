// Contracts the API works with, from the deployment written by
// blockchain/scripts/deploy.js (DEPLOYMENT_FILE, mounted in docker-compose).
import { readDeployment } from './deployment.js';
import { DEFAULT_RPC_URL } from './constants.js';

function loadDeployment() {
  const file = process.env.DEPLOYMENT_FILE;
  if (!file) return null;
  try {
    return readDeployment(file);
  } catch (err) {
    console.warn(`[config] cannot read DEPLOYMENT_FILE ${file}: ${err.message}`);
    return null;
  }
}

const deployment = loadDeployment();

/** Public chain settings, served to the frontend by GET /config. */
export const chainConfig = Object.freeze({
  chainId: Number(process.env.CHAIN_ID || deployment?.chainId || 31337),
  marketFactory: deployment?.marketFactory ?? null,
  parimutuelStrategy: deployment?.parimutuelStrategy ?? null,
  // the browser reaches the node through the published port, not through RPC_URL
  rpcUrl: process.env.PUBLIC_RPC_URL || DEFAULT_RPC_URL,
});

/**
 * Payout strategies a draft may use: STRATEGY_ADDRESSES (comma-separated) or
 * the strategy of the deployment. Empty means "not configured": any address.
 */
export const allowedStrategies = new Set(
  (process.env.STRATEGY_ADDRESSES || deployment?.parimutuelStrategy || '')
    .split(',')
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean),
);
