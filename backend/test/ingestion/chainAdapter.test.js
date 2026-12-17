import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Interface } from 'ethers';
import { EthersChainAdapter } from '../../src/ingestion/adapter/EthersChainAdapter.js';
import { InMemoryChainAdapter } from '../../src/ingestion/adapter/InMemoryChainAdapter.js';

// Minimal ABIs with the same event signatures as the contracts.
// MarketCreated here is simplified: the adapter decodes it from the real ABI
// without knowing its fields.
const MARKET_ABI = [
  'event StakePlaced(address indexed user, uint8 position, uint256 amount)',
  'event MarketClosed()',
  'event AttestSubmitted(address indexed oracle, bool isAboveThreshold)',
  'event CancelVoteSubmitted(address indexed oracle, uint8 voteCount)',
  'event MarketResolved(uint8 winningOutcome)',
  'event MarketCancelled(string reason)',
  'event PayoutClaimed(address indexed user, uint256 amount)',
];
const FACTORY_ABI = [
  'event MarketCreated(address indexed market, address indexed creator, bytes32 metadataHash, address[3] oracles)',
];

const FACTORY = '0x' + 'F'.repeat(40);
const MARKET_A = '0x' + 'A'.repeat(40);
const MARKET_B = '0x' + 'B'.repeat(40);
const USER = '0x' + 'C'.repeat(40);

const marketIface = new Interface(MARKET_ABI);
const factoryIface = new Interface(FACTORY_ABI);

// Fake ethers provider: stores raw logs and answers getLogs like a node.
class FakeProvider {
  constructor({ tip = 100, finalized = 90, maxRange = Infinity } = {}) {
    Object.assign(this, { tip, finalized, maxRange, logs: [], getLogsCalls: [], getBlockCalls: [] });
  }
  addLog(iface, eventName, values, { address, blockNumber, index }) {
    const { topics, data } = iface.encodeEventLog(eventName, values);
    this.logs.push({
      address,
      topics,
      data,
      blockNumber,
      index,
      transactionHash: '0x' + `${blockNumber}`.padStart(32, 'A') + `${index}`.padStart(32, '0'),
    });
  }
  async getBlockNumber() {
    return this.tip;
  }
  async getBlock(tag) {
    this.getBlockCalls.push(tag);
    const number = tag === 'finalized' ? this.finalized : tag;
    return { number, timestamp: BigInt(1_700_000_000 + number * 12) };
  }
  async getLogs({ address, topics, fromBlock, toBlock }) {
    this.getLogsCalls.push({ fromBlock, toBlock });
    if (toBlock - fromBlock + 1 > this.maxRange) throw new Error('block range too large');
    const addrs = new Set([address].flat().map((a) => a.toLowerCase()));
    return this.logs.filter(
      (l) =>
        addrs.has(l.address.toLowerCase()) &&
        topics[0].includes(l.topics[0]) &&
        l.blockNumber >= fromBlock &&
        l.blockNumber <= toBlock,
    );
  }
}

function makeAdapter(provider, opts = {}) {
  return new EthersChainAdapter({
    provider,
    factoryAddress: FACTORY,
    factoryAbi: FACTORY_ABI,
    marketAbi: MARKET_ABI,
    ...opts,
  });
}

// ---------------------------------------------------------------- Ethers adapter

test('safe block uses the finalized tag when confirmations = 0', async () => {
  const provider = new FakeProvider({ tip: 100, finalized: 90 });
  assert.equal(await makeAdapter(provider).getSafeBlockNumber(), 90);
  assert.deepEqual(provider.getBlockCalls, ['finalized']);
});

test('safe block is tip - N on networks without finality', async () => {
  const provider = new FakeProvider({ tip: 100 });
  assert.equal(await makeAdapter(provider, { confirmations: 5 }).getSafeBlockNumber(), 95);
  assert.equal(await makeAdapter(new FakeProvider({ tip: 2 }), { confirmations: 5 }).getSafeBlockNumber(), 0);
});

test('decodes market events into plain, normalized objects', async () => {
  const provider = new FakeProvider();
  provider.addLog(marketIface, 'StakePlaced', [USER, 1, 10n ** 18n], { address: MARKET_A, blockNumber: 7, index: 2 });
  const [ev] = await makeAdapter(provider).getMarketEvents([MARKET_A], 0, 10);

  assert.equal(ev.name, 'StakePlaced');
  assert.equal(ev.contractAddress, MARKET_A.toLowerCase());
  assert.equal(ev.blockNumber, 7);
  assert.equal(ev.logIndex, 2);
  assert.equal(ev.txHash, ev.txHash.toLowerCase());
  assert.deepEqual(ev.blockTime, new Date((1_700_000_000 + 7 * 12) * 1000));
  assert.deepEqual(ev.args, { user: USER.toLowerCase(), position: 1, amount: 10n ** 18n });
});

test('decodes factory events, including address arrays', async () => {
  const provider = new FakeProvider();
  const oracles = ['0x' + '1'.repeat(40), '0x' + '2'.repeat(40), '0x' + '3'.repeat(40)];
  provider.addLog(factoryIface, 'MarketCreated', [MARKET_A, USER, '0x' + 'AB'.repeat(32), oracles], {
    address: FACTORY, blockNumber: 3, index: 0,
  });
  const [ev] = await makeAdapter(provider).getFactoryEvents(0, 10);
  assert.equal(ev.name, 'MarketCreated');
  assert.equal(ev.args.market, MARKET_A.toLowerCase());
  assert.equal(ev.args.metadataHash, '0x' + 'ab'.repeat(32));
  assert.deepEqual(ev.args.oracles, oracles);
});

test('returns events of several markets sorted by block and log index', async () => {
  const provider = new FakeProvider();
  provider.addLog(marketIface, 'MarketClosed', [], { address: MARKET_B, blockNumber: 9, index: 0 });
  provider.addLog(marketIface, 'PayoutClaimed', [USER, 5n], { address: MARKET_A, blockNumber: 4, index: 3 });
  provider.addLog(marketIface, 'AttestSubmitted', [USER, true], { address: MARKET_A, blockNumber: 4, index: 1 });
  const events = await makeAdapter(provider).getMarketEvents([MARKET_A, MARKET_B], 0, 10);
  assert.deepEqual(events.map((e) => [e.blockNumber, e.logIndex]), [[4, 1], [4, 3], [9, 0]]);
});

test('ignores markets that were not requested and skips the call with no addresses', async () => {
  const provider = new FakeProvider();
  provider.addLog(marketIface, 'MarketClosed', [], { address: MARKET_B, blockNumber: 1, index: 0 });
  const adapter = makeAdapter(provider);
  assert.deepEqual(await adapter.getMarketEvents([MARKET_A], 0, 10), []);
  provider.getLogsCalls.length = 0;
  assert.deepEqual(await adapter.getMarketEvents([], 0, 10), []);
  assert.equal(provider.getLogsCalls.length, 0);
});

test('splits the range into batches of batchSize blocks', async () => {
  const provider = new FakeProvider();
  await makeAdapter(provider, { batchSize: 100 }).getMarketEvents([MARKET_A], 0, 249);
  assert.deepEqual(provider.getLogsCalls, [
    { fromBlock: 0, toBlock: 99 },
    { fromBlock: 100, toBlock: 199 },
    { fromBlock: 200, toBlock: 249 },
  ]);
});

test('halves a batch rejected by the node and keeps every log', async () => {
  const provider = new FakeProvider({ maxRange: 30 });
  for (let b = 0; b < 100; b += 10) {
    provider.addLog(marketIface, 'MarketClosed', [], { address: MARKET_A, blockNumber: b, index: 0 });
  }
  const events = await makeAdapter(provider, { batchSize: 100 }).getMarketEvents([MARKET_A], 0, 99);
  assert.equal(events.length, 10);
  assert.ok(provider.getLogsCalls.length > 1, 'the rejected batch was split');
});

test('fetches each block timestamp once', async () => {
  const provider = new FakeProvider();
  provider.addLog(marketIface, 'MarketClosed', [], { address: MARKET_A, blockNumber: 5, index: 0 });
  provider.addLog(marketIface, 'PayoutClaimed', [USER, 1n], { address: MARKET_A, blockNumber: 5, index: 1 });
  await makeAdapter(provider).getMarketEvents([MARKET_A], 0, 10);
  assert.deepEqual(provider.getBlockCalls, [5]);
});

test('rejects invalid ranges', async () => {
  await assert.rejects(makeAdapter(new FakeProvider()).getFactoryEvents(-1, 5), RangeError);
});

// ---------------------------------------------------------------- In-memory adapter

test('in-memory adapter filters by emitter, event type and range', async () => {
  const chain = new InMemoryChainAdapter({ factoryAddress: FACTORY });
  chain.emit({ name: 'MarketCreated', contractAddress: FACTORY, blockNumber: 1, args: { market: MARKET_A.toLowerCase() } });
  chain.emit({ name: 'StakePlaced', contractAddress: MARKET_A, blockNumber: 2, args: { amount: 7n } });
  chain.emit({ name: 'StakePlaced', contractAddress: MARKET_B, blockNumber: 2 });
  chain.emit({ name: 'MarketClosed', contractAddress: MARKET_A, blockNumber: 20 });
  chain.setSafeBlock(10);

  assert.equal(await chain.getSafeBlockNumber(), 10);
  assert.equal((await chain.getFactoryEvents(0, 10)).length, 1);
  const events = await chain.getMarketEvents([MARKET_A], 0, 10);
  assert.deepEqual(events.map((e) => e.name), ['StakePlaced']);
  assert.equal(events[0].args.amount, 7n);
});

test('in-memory adapter gives unique (txHash, logIndex) and returns copies', async () => {
  const chain = new InMemoryChainAdapter();
  const a = chain.emit({ name: 'MarketClosed', contractAddress: MARKET_A, blockNumber: 3 });
  const b = chain.emit({ name: 'PayoutClaimed', contractAddress: MARKET_A, blockNumber: 3 });
  assert.equal(b.logIndex, 1);
  assert.notEqual(a.txHash, b.txHash);
  const [first] = await chain.getMarketEvents([MARKET_A], 0, 5);
  first.name = 'changed';
  assert.equal((await chain.getMarketEvents([MARKET_A], 0, 5))[0].name, 'MarketClosed');
});

test('in-memory adapter can simulate one RPC failure', async () => {
  const chain = new InMemoryChainAdapter();
  chain.failNext = new Error('node down');
  await assert.rejects(chain.getSafeBlockNumber(), /node down/);
  assert.equal(await chain.getSafeBlockNumber(), 0);
});

test('without an address filter, any emitter is read and undecodable logs are skipped', async () => {
  const provider = new FakeProvider();
  provider.addLog(marketIface, 'MarketClosed', [], { address: MARKET_A, blockNumber: 1, index: 0 });
  provider.addLog(marketIface, 'MarketClosed', [], { address: MARKET_B, blockNumber: 2, index: 0 });
  // same topic, malformed data (e.g. another contract with a different layout)
  const bad = new Interface(['event StakePlaced(address indexed user, uint8 position, uint256 amount)']);
  const { topics } = bad.encodeEventLog('StakePlaced', [USER, 0, 1n]);
  provider.logs.push({ address: MARKET_B, topics, data: '0x', blockNumber: 3, index: 0, transactionHash: '0x' + '9'.repeat(64) });
  provider.getLogs = async function ({ address, topics: t, fromBlock, toBlock }) {
    assert.equal(address, undefined);
    return this.logs.filter((l) => t[0].includes(l.topics[0]) && l.blockNumber >= fromBlock && l.blockNumber <= toBlock);
  };
  const events = await makeAdapter(provider).getMarketEvents(null, 0, 10);
  assert.deepEqual(events.map((e) => e.contractAddress), [MARKET_A.toLowerCase(), MARKET_B.toLowerCase()]);
});
