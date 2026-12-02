import { readFileSync } from 'node:fs';

// ABIs exported from the contracts to shared/abis (cd blockchain && npm run export:shared).
// The path is relative to this file: <repo>/shared on the host, /shared in
// docker-compose, where the folder is mounted read-only.
function loadAbi(name) {
  const url = new URL(`../../../../shared/abis/${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8'));
}

export const CAMPUS_MARKET_ABI = loadAbi('CampusMarket');
export const MARKET_FACTORY_ABI = loadAbi('MarketFactory');
