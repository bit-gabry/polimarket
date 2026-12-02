import { Interface, JsonRpcProvider } from 'ethers';
import {
  FACTORY_EVENTS,
  MARKET_EVENTS,
  assertRange,
  byChainOrder,
} from './ChainAdapter.js';

/**
 * Real ChainAdapter backed by Ethers.js v6 and eth_getLogs.
 *
 * Options:
 *  - rpcUrl / provider   JSON-RPC endpoint, or an existing provider (tests)
 *  - factoryAddress      deployed MarketFactory address
 *  - factoryAbi, marketAbi
 *  - confirmations       0 = use the 'finalized' tag (Sepolia);
 *                        N > 0 = tip - N (local Hardhat, which has no finality)
 *  - batchSize           max blocks per eth_getLogs call (default 2000)
 */
export class EthersChainAdapter {
  constructor({
    rpcUrl,
    provider,
    factoryAddress,
    factoryAbi,
    marketAbi,
    confirmations = 0,
    batchSize = 2000,
  }) {
    if (!factoryAddress) throw new Error('factoryAddress is required');
    this.provider = provider ?? new JsonRpcProvider(rpcUrl);
    this.factoryAddress = factoryAddress.toLowerCase();
    this.factoryIface = new Interface(factoryAbi);
    this.marketIface = new Interface(marketAbi);
    this.confirmations = confirmations;
    this.batchSize = batchSize;

    this.factoryTopics = FACTORY_EVENTS.map((n) => this.factoryIface.getEvent(n).topicHash);
    this.marketTopics = MARKET_EVENTS.map((n) => this.marketIface.getEvent(n).topicHash);
  }

  async getSafeBlockNumber() {
    if (this.confirmations > 0) {
      const tip = await this.provider.getBlockNumber();
      return Math.max(0, tip - this.confirmations);
    }
    const block = await this.provider.getBlock('finalized');
    if (!block) throw new Error('RPC node returned no finalized block');
    return block.number;
  }

  async getFactoryEvents(fromBlock, toBlock) {
    assertRange(fromBlock, toBlock);
    const logs = await this.#getLogsBatched(
      { address: this.factoryAddress, topics: [this.factoryTopics] },
      fromBlock,
      toBlock,
    );
    return this.#decode(logs, this.factoryIface);
  }

  async getMarketEvents(addresses, fromBlock, toBlock) {
    assertRange(fromBlock, toBlock);
    if (addresses !== null && addresses.length === 0) return [];
    const filter = { topics: [this.marketTopics] };
    if (addresses !== null) filter.address = addresses.map((a) => a.toLowerCase());
    const logs = await this.#getLogsBatched(filter, fromBlock, toBlock);
    return this.#decode(logs, this.marketIface);
  }

  // Splits [from, to] into batches of batchSize blocks. If the node rejects a
  // batch (too many results / range too large), the batch is halved and retried.
  async #getLogsBatched(filter, fromBlock, toBlock) {
    const all = [];
    for (let start = fromBlock; start <= toBlock; start += this.batchSize) {
      const end = Math.min(start + this.batchSize - 1, toBlock);
      all.push(...(await this.#getLogsSplitting(filter, start, end)));
    }
    return all;
  }

  async #getLogsSplitting(filter, fromBlock, toBlock) {
    try {
      return await this.provider.getLogs({ ...filter, fromBlock, toBlock });
    } catch (err) {
      if (fromBlock === toBlock) throw err;
      const mid = Math.floor((fromBlock + toBlock) / 2);
      const left = await this.#getLogsSplitting(filter, fromBlock, mid);
      const right = await this.#getLogsSplitting(filter, mid + 1, toBlock);
      return [...left, ...right];
    }
  }

  async #decode(logs, iface) {
    const times = await this.#blockTimes(logs);
    const events = [];
    for (const log of logs) {
      // Without an address filter, other contracts with the same event
      // signature can match: logs that cannot be decoded are skipped.
      let parsed = null;
      try {
        parsed = iface.parseLog({ topics: log.topics, data: log.data });
      } catch {
        parsed = null;
      }
      if (!parsed) continue;
      events.push({
        name: parsed.name,
        contractAddress: log.address.toLowerCase(),
        blockNumber: log.blockNumber,
        blockTime: times.get(log.blockNumber),
        txHash: log.transactionHash.toLowerCase(),
        logIndex: log.index,
        args: toPlainArgs(parsed),
      });
    }
    return events.sort(byChainOrder);
  }

  // One getBlock per distinct block number, not one per log.
  async #blockTimes(logs) {
    const numbers = [...new Set(logs.map((l) => l.blockNumber))];
    const blocks = await Promise.all(numbers.map((n) => this.provider.getBlock(n)));
    return new Map(blocks.map((b, i) => [numbers[i], new Date(Number(b.timestamp) * 1000)]));
  }
}

// Converts ethers' Result into a plain object keyed by parameter name.
function toPlainArgs(parsed) {
  const args = {};
  parsed.fragment.inputs.forEach((param, i) => {
    args[param.name || `arg${i}`] = normalize(parsed.args[i], param);
  });
  return args;
}

function normalize(value, param) {
  if (param.baseType === 'array') {
    return Array.from(value, (v) => normalize(v, param.arrayChildren));
  }
  if (param.type === 'address') return value.toLowerCase();
  if (param.type === 'uint8') return Number(value); // Solidity enums (State, Outcome)
  if (param.type === 'bytes32') return value.toLowerCase();
  return value; // uint256 stays BigInt, bool and string unchanged
}
