/**
 * Contract between the ingestion engine and the blockchain (Adapter pattern).
 *
 * The ingestion engine only talks to this interface, so the real Ethers.js
 * implementation (EthersChainAdapter) and the in-memory one used in tests
 * (InMemoryChainAdapter) are interchangeable.
 *
 * Every method returns events already decoded into this shape:
 *
 * @typedef {Object} ChainEvent
 * @property {string} name            Solidity event name, e.g. 'StakePlaced'
 * @property {string} contractAddress lowercase 0x address of the emitter
 * @property {number} blockNumber
 * @property {Date}   blockTime       timestamp of the block
 * @property {string} txHash          lowercase 0x transaction hash
 * @property {number} logIndex        position of the log inside the block
 * @property {Object} args            event arguments by name: addresses are
 *                                    lowercase strings, uint8 enums are numbers,
 *                                    uint256 values stay BigInt (Wei)
 *
 * Events are always sorted by (blockNumber, logIndex).
 *
 * @typedef {Object} ChainAdapter
 * @property {() => Promise<number>} getSafeBlockNumber
 *   Highest block that can be ingested: the 'finalized' block on Sepolia, or
 *   tip - N confirmations on networks without finality (local Hardhat).
 * @property {(fromBlock: number, toBlock: number) => Promise<ChainEvent[]>} getFactoryEvents
 *   MarketCreated events of the MarketFactory in [fromBlock, toBlock].
 * @property {(addresses: string[] | null, fromBlock: number, toBlock: number) => Promise<ChainEvent[]>} getMarketEvents
 *   CampusMarket events (StakePlaced, MarketClosed, AttestSubmitted,
 *   CancelVoteSubmitted, MarketResolved, MarketCancelled, PayoutClaimed) in
 *   [fromBlock, toBlock],
 *   emitted by the given market contracts, or by any contract when addresses
 *   is null (the repositories then ignore contracts that are not indexed).
 */

/** CampusMarket events read by the ingestion engine. */
export const MARKET_EVENTS = Object.freeze([
  'StakePlaced',
  'MarketClosed',
  'AttestSubmitted',
  'CancelVoteSubmitted',
  'MarketResolved',
  'MarketCancelled',
  'PayoutClaimed',
]);

/** MarketFactory events read by the ingestion engine. */
export const FACTORY_EVENTS = Object.freeze(['MarketCreated']);

/** Sort helper shared by both implementations. */
export function byChainOrder(a, b) {
  return a.blockNumber - b.blockNumber || a.logIndex - b.logIndex;
}

/** Throws if a block range is not valid. */
export function assertRange(fromBlock, toBlock) {
  if (!Number.isInteger(fromBlock) || !Number.isInteger(toBlock) || fromBlock < 0) {
    throw new RangeError(`Invalid block range [${fromBlock}, ${toBlock}]`);
  }
}
