// Web3 Ethers.js v6 service layer for direct on-chain contract interactions

import { Contract, JsonRpcProvider, parseEther } from 'ethers';
import { MARKET_FACTORY_ABI, CAMPUS_MARKET_ABI, STRATEGY_ABI } from '../config/abis';
import { configService } from './configService';

let readProvider = null;
let readProviderUrl = null;

async function getReadProvider() {
  const { rpcUrl } = await configService.get();
  if (!readProvider || readProviderUrl !== rpcUrl) {
    readProvider?.destroy();
    readProvider = new JsonRpcProvider(rpcUrl, undefined, { cacheTimeout: -1 });
    readProviderUrl = rpcUrl;
  }
  return readProvider;
}

// Reads the nonce directly from the node instead of relying on the injected
// wallet cache: transactions sent by scripts/keeper or a chain reset can leave
// Rabby/MetaMask with a stale nonce ("nonce too high" / "nonce too low").
async function withFreshNonce(signer, overrides = {}) {
  const address = await signer.getAddress();
  let nonce;
  try {
    const provider = await getReadProvider();
    nonce = await provider.getTransactionCount(address, 'pending');
  } catch {
    nonce = await signer.provider.getTransactionCount(address, 'pending');
  }
  return { ...overrides, nonce };
}

function parseReceiptEvents(contract, receipt, eventName, contractAddress = null) {
  const target = contractAddress?.toLowerCase();
  const matches = [];
  for (const log of receipt.logs) {
    if (target && log.address.toLowerCase() !== target) continue;
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed?.name === eventName) matches.push(parsed);
    } catch {
      // not an event of this ABI
    }
  }
  return matches;
}

/**
 * Ethers.js v6 service layer for direct on-chain contract interactions and node-synced nonces.
 */
export const web3Service = {
  /**
   * Returns a MarketFactory contract instance.
   * @param {string} address
   * @param {import('ethers').ContractRunner} runner
   * @returns {Contract}
   */
  getFactoryContract(address, runner) {
    return new Contract(address, MARKET_FACTORY_ABI, runner);
  },

  /**
   * Reads an address's ETH balance using a transient read-only provider configured
   * from GET /config (independent of whichever wallet is active in the browser).
   * @param {string} address
   * @returns {Promise<bigint>}
   */
  async getWalletBalance(address) {
    const { rpcUrl } = await configService.get();
    const provider = new JsonRpcProvider(rpcUrl);
    try {
      return await provider.getBalance(address);
    } finally {
      provider.destroy();
    }
  },

  /**
   * Deploys a market through the factory (whitelisted representative only)
   * and returns the address announced by `MarketCreated`.
   * @param {string} factoryAddress
   * @param {import('ethers').Signer} signer
   * @param {{ metadataHash: string, strategy: string, deadline: number, trialStart: number, trialEnd: number, resolutionDeadline: number }} params
   * @returns {Promise<string|undefined>}
   */
  async createMarket(factoryAddress, signer, { metadataHash, strategy, deadline, trialStart, trialEnd, resolutionDeadline }) {
    const factory = this.getFactoryContract(factoryAddress, signer);
    const tx = await factory.createMarket(
      metadataHash,
      strategy,
      deadline,
      trialStart,
      trialEnd,
      resolutionDeadline,
      await withFreshNonce(signer),
    );
    const receipt = await tx.wait();
    const [created] = parseReceiptEvents(factory, receipt, 'MarketCreated');
    return created?.args.marketAddress;
  },

  /**
   * Adds (`true`) or removes (`false`) a representative wallet from the factory
   * whitelist; the factory accepts the call from its admin or from an oracle.
   * @param {string} factoryAddress
   * @param {import('ethers').Signer} signer
   * @param {string} representative
   * @param {boolean} status
   * @returns {Promise<import('ethers').TransactionReceipt>}
   */
  async setRepresentativeStatus(factoryAddress, signer, representative, status) {
    const factory = this.getFactoryContract(factoryAddress, signer);
    const tx = await factory.setRepresentativeStatus(
      representative,
      status,
      await withFreshNonce(signer),
    );
    return tx.wait();
  },

  /**
   * Returns a CampusMarket contract instance.
   * @param {string} address
   * @param {import('ethers').ContractRunner} runner
   * @returns {Contract}
   */
  getCampusMarketContract(address, runner) {
    return new Contract(address, CAMPUS_MARKET_ABI, runner);
  },

  /**
   * Returns a Strategy contract instance.
   * @param {string} address
   * @param {import('ethers').ContractRunner} runner
   * @returns {Contract}
   */
  getStrategyContract(address, runner) {
    return new Contract(address, STRATEGY_ABI, runner);
  },

  /**
   * Places an In Favor (`0`) or Against (`1`) stake on a CampusMarket contract.
   * @param {string} marketAddress
   * @param {import('ethers').Signer} signer
   * @param {0|1} position
   * @param {string|number} etherAmount
   * @returns {Promise<import('ethers').TransactionReceipt>}
   */
  async stake(marketAddress, signer, position, etherAmount) {
    const contract = this.getCampusMarketContract(marketAddress, signer);
    const value = parseEther(etherAmount.toString());
    const overrides = { ...(await withFreshNonce(signer)), value };
    // The contract exposes two payable entry points instead of a position arg.
    const tx = position === 0
      ? await contract.stakeInFavor(overrides)
      : await contract.stakeAgainst(overrides);
    return tx.wait();
  },

  /**
   * Submits an oracle attestation (authorized committee member only).
   * @param {string} marketAddress
   * @param {import('ethers').Signer} signer
   * @param {boolean} isAboveThreshold
   * @returns {Promise<import('ethers').TransactionReceipt>}
   */
  async attest(marketAddress, signer, isAboveThreshold) {
    const contract = this.getCampusMarketContract(marketAddress, signer);
    const tx = await contract.attest(isAboveThreshold, await withFreshNonce(signer));
    return tx.wait();
  },

  /**
   * Records an oracle's vote to cancel the market (2-of-3 quorum required).
   * @param {string} marketAddress
   * @param {import('ethers').Signer} signer
   * @returns {Promise<import('ethers').TransactionReceipt>}
   */
  async voteCancel(marketAddress, signer) {
    const contract = this.getCampusMarketContract(marketAddress, signer);
    const tx = await contract.voteCancel(await withFreshNonce(signer));
    return tx.wait();
  },

  /**
   * Pull payment claim: withdraws user's payout share or cancellation refund.
   * The transaction value is always 0: the amount paid is read from the
   * `PayoutClaimed` event of the receipt (`null` if not found).
   * @param {string} marketAddress
   * @param {import('ethers').Signer} signer
   * @returns {Promise<{ receipt: import('ethers').TransactionReceipt, amount: bigint | null }>}
   */
  async claim(marketAddress, signer) {
    const contract = this.getCampusMarketContract(marketAddress, signer);
    const tx = await contract.claim(await withFreshNonce(signer));
    const receipt = await tx.wait();
    const user = (await signer.getAddress()).toLowerCase();
    const claimed = parseReceiptEvents(contract, receipt, 'PayoutClaimed', marketAddress).find(
      (parsed) => parsed.args.user.toLowerCase() === user
    );
    const amount = claimed ? claimed.args.amount : null;
    return { receipt, amount };
  },

  /**
   * Closes market if deadline passed (permissionless keeper or student).
   * @param {string} marketAddress
   * @param {import('ethers').Signer} signer
   * @returns {Promise<import('ethers').TransactionReceipt>}
   */
  async closeMarket(marketAddress, signer) {
    const contract = this.getCampusMarketContract(marketAddress, signer);
    const tx = await contract.closeMarket(await withFreshNonce(signer));
    return tx.wait();
  },

  /**
   * Cancels market if resolution deadline passed without 2-of-3 quorum.
   * @param {string} marketAddress
   * @param {import('ethers').Signer} signer
   * @returns {Promise<import('ethers').TransactionReceipt>}
   */
  async cancelMarketDueToTimeout(marketAddress, signer) {
    const contract = this.getCampusMarketContract(marketAddress, signer);
    const tx = await contract.cancelMarketDueToTimeout(await withFreshNonce(signer));
    return tx.wait();
  },
};
