import {
  FACTORY_EVENTS,
  MARKET_EVENTS,
  assertRange,
  byChainOrder,
} from './ChainAdapter.js';

/**
 * In-memory ChainAdapter for unit tests: no RPC node, no ABI.
 * Tests push already-decoded events and move the safe block forward by hand.
 *
 *   const chain = new InMemoryChainAdapter({ factoryAddress: '0xf…' });
 *   chain.emit({ name: 'MarketCreated', contractAddress: '0xf…', blockNumber: 5, args: {…} });
 *   chain.setSafeBlock(10);
 */
export class InMemoryChainAdapter {
  constructor({ factoryAddress = '0x' + 'f'.repeat(40) } = {}) {
    this.factoryAddress = factoryAddress.toLowerCase();
    this.events = [];
    this.safeBlock = 0;
    this.calls = []; // every query, so tests can check batching and ranges
    this.failNext = null; // set to an Error to simulate one RPC failure
  }

  setSafeBlock(n) {
    this.safeBlock = n;
  }

  /** Adds an event. Missing fields get deterministic defaults. */
  emit(event) {
    const logIndex =
      event.logIndex ?? this.events.filter((e) => e.blockNumber === event.blockNumber).length;
    const full = {
      blockTime: new Date(event.blockNumber * 12_000),
      txHash: '0x' + `${event.blockNumber}`.padStart(32, '0') + `${logIndex}`.padStart(32, '0'),
      args: {},
      ...event,
      contractAddress: event.contractAddress.toLowerCase(),
      logIndex,
    };
    this.events.push(full);
    return full;
  }

  async getSafeBlockNumber() {
    this.#maybeFail();
    return this.safeBlock;
  }

  async getFactoryEvents(fromBlock, toBlock) {
    assertRange(fromBlock, toBlock);
    this.#maybeFail();
    this.calls.push({ method: 'getFactoryEvents', fromBlock, toBlock });
    return this.#select(
      (e) => e.contractAddress === this.factoryAddress && FACTORY_EVENTS.includes(e.name),
      fromBlock,
      toBlock,
    );
  }

  async getMarketEvents(addresses, fromBlock, toBlock) {
    assertRange(fromBlock, toBlock);
    this.#maybeFail();
    this.calls.push({ method: 'getMarketEvents', fromBlock, toBlock });
    this.calls[this.calls.length - 1].addresses = addresses && [...addresses];
    const wanted = addresses && new Set(addresses.map((a) => a.toLowerCase()));
    return this.#select(
      (e) =>
        (wanted ? wanted.has(e.contractAddress) : e.contractAddress !== this.factoryAddress) &&
        MARKET_EVENTS.includes(e.name),
      fromBlock,
      toBlock,
    );
  }

  #select(match, fromBlock, toBlock) {
    return this.events
      .filter((e) => match(e) && e.blockNumber >= fromBlock && e.blockNumber <= toBlock)
      .map((e) => structuredClone(e)) // callers cannot mutate the fake chain
      .sort(byChainOrder);
  }

  #maybeFail() {
    if (this.failNext) {
      const err = this.failNext;
      this.failNext = null;
      throw err;
    }
  }
}
