// Deployment file written by blockchain/scripts/deploy.js and deploy-local.js:
// chainId, MarketFactory and ParimutuelStrategy addresses, oracle registry and
// deployment block. docker-compose mounts it at /deployments/localhost.json and
// sets DEPLOYMENT_FILE.
import { existsSync, readFileSync } from 'node:fs';

/**
 * Where a local deployment is found when DEPLOYMENT_FILE is not set: the file
 * of the last `npm run deploy:local`, then the copy exported to shared/.
 */
export const LOCAL_DEPLOYMENT_FILES = Object.freeze([
  new URL('../../../blockchain/deployments/localhost.json', import.meta.url),
  new URL('../../../shared/deployments/localhost.json', import.meta.url),
]);

/** Parses a deployment file. Throws if it is missing or not valid JSON. */
export function readDeployment(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

/**
 * Deployment of the first file that exists among DEPLOYMENT_FILE and the
 * fallbacks (in this order).
 * @param {{ fallbacks?: (string | URL)[] }} [options]
 * @returns {object | null} null if no file exists
 */
export function findDeployment({ fallbacks = [] } = {}) {
  const candidates = [process.env.DEPLOYMENT_FILE, ...fallbacks].filter(Boolean);
  const file = candidates.find((candidate) => existsSync(candidate));
  return file ? readDeployment(file) : null;
}
