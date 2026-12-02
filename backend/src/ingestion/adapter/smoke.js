// Quick manual check of the adapter against a real node.
//   RPC_URL=http://localhost:8545 FACTORY_ADDRESS=0x... CONFIRMATIONS=1 node src/ingestion/adapter/smoke.js
import 'dotenv/config';
import { EthersChainAdapter } from './EthersChainAdapter.js';
import { CAMPUS_MARKET_ABI, MARKET_FACTORY_ABI } from './abis.js';

const adapter = new EthersChainAdapter({
  rpcUrl: process.env.RPC_URL ?? 'http://localhost:8545',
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

// The market address field name comes from the real MarketCreated event:
// print the args above, then adjust 'market' below if it has another name.
const markets = created.map((e) => e.args.market ?? e.args.marketAddress).filter(Boolean);
const events = await adapter.getMarketEvents(markets, 0, safe);
console.log(`CampusMarket events: ${events.length}`);
for (const e of events) console.log(e.blockNumber, e.logIndex, e.name, e.args);
