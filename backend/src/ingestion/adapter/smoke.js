// Quick manual check of the adapter against a real node.
//   RPC_URL=http://localhost:8545 FACTORY_ADDRESS=0x... CONFIRMATIONS=1 node src/ingestion/adapter/smoke.js
import 'dotenv/config';
import { EthersChainAdapter } from './EthersChainAdapter.js';
import { CAMPUS_MARKET_ABI, MARKET_FACTORY_ABI } from './abis.js';
import { DEFAULT_RPC_URL } from '../../config/constants.js';

const adapter = new EthersChainAdapter({
  rpcUrl: process.env.RPC_URL ?? DEFAULT_RPC_URL,
  factoryAddress: process.env.FACTORY_ADDRESS,
  factoryAbi: MARKET_FACTORY_ABI,
  marketAbi: CAMPUS_MARKET_ABI,
  confirmations: Number(process.env.CONFIRMATIONS ?? 0),
});

const safe = await adapter.getSafeBlockNumber();
console.log('safe block:', safe);

const created = await adapter.getFactoryEvents(0, safe);
console.log(`MarketCreated events: ${created.length}`);
for (const e of created) console.log(e.blockNumber, e.args);

const markets = created.map((e) => e.args.marketAddress);
const events = await adapter.getMarketEvents(markets, 0, safe);
console.log(`CampusMarket events: ${events.length}`);
for (const e of events) console.log(e.blockNumber, e.logIndex, e.name, e.args);
