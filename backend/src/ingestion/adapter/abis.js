import { readFileSync } from 'node:fs';

// Temporary location of the ABIs, copied from blockchain/artifacts.
// When Davide's shared/ export is ready, change only these two paths.
function loadAbi(fileName) {
  const url = new URL(`../abi/${fileName}`, import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8'));
}

export const CAMPUS_MARKET_ABI = loadAbi('CampusMarket.json');
export const MARKET_FACTORY_ABI = loadAbi('MarketFactory.json');
