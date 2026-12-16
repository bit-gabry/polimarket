// Public test accounts of the local Hardhat node (chainId 31337). Their keys
// are published with Hardhat: never use them on a real network.
//   #0 MarketFactory admin   #1-#3 oracles   #4 representative
//   #5-#18 students          #19 Keeper (KEEPER_PRIVATE_KEY in docker-compose)
import { HDNodeWallet } from 'ethers';

export const HARDHAT_CHAIN_ID = 31337n;
export const HARDHAT_MNEMONIC = 'test test test test test test test test test test test junk';

/** Wallet of Hardhat account #index (not connected to a provider). */
export const hardhatAccount = (index) =>
  HDNodeWallet.fromPhrase(HARDHAT_MNEMONIC, undefined, `m/44'/60'/0'/0/${index}`);

/**
 * Throws unless the provider is connected to the local Hardhat chain.
 * @param {import('ethers').Provider} provider
 * @param {(chainId: bigint) => string} [message] error text for another chain
 * @returns {Promise<bigint>} the chain id
 */
export async function assertHardhat(provider, message = (chainId) => `Refusing to run on chainId ${chainId}: Hardhat only`) {
  const { chainId } = await provider.getNetwork();
  if (chainId !== HARDHAT_CHAIN_ID) throw new Error(message(chainId));
  return chainId;
}
