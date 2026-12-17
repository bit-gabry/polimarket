// Publication of a proposal: the backend stores the proposal text and its
// metadata hash, then the representative's wallet deploys the market. The
// ingestion engine links the new contract to that record through the hash.
// Proposals are never kept as drafts: if the publication fails, the record is
// deleted (see CreateMarketPage).
import { configService } from './configService';
import { web3Service } from './web3Service';

const toSeconds = (value) => Math.floor(new Date(value).getTime() / 1000);

/**
 * Checks done before anything is saved: wallet connected, wallet whitelisted
 * on the factory, betting deadline still in the future.
 * @param {{ deadline: string }} proposal
 * @param {{ signer: import('ethers').Signer, account: string }} wallet
 * @returns {Promise<string>} MarketFactory address
 */
export async function assertCanPublish(proposal, { signer, account }) {
  if (!signer || !account) {
    throw new Error('Connect the representative wallet to sign the publication.');
  }
  const { marketFactory } = await configService.get();
  if (!marketFactory) throw new Error('MarketFactory address not available from the backend.');

  const factory = web3Service.getFactoryContract(marketFactory, signer);
  if (!(await factory.isWhitelistedRepresentative(account))) {
    throw new Error(
      'This wallet is not yet enabled as an on-chain representative: ask an oracle to approve it.'
    );
  }
  if (toSeconds(proposal.deadline) <= Math.floor(Date.now() / 1000)) {
    throw new Error('The betting deadline has already passed: choose future dates.');
  }
  return marketFactory;
}

/**
 * True when a failed publication certainly created no market, so the saved
 * proposal can be discarded: the user refused the signature, the transaction
 * reverted, or a check failed before anything was sent.
 * @param {unknown} err
 * @returns {boolean}
 */
export function publicationSurelyFailed(err) {
  return !err?.code || err.code === 'ACTION_REJECTED' || err.code === 'CALL_EXCEPTION';
}

/**
 * @param {{ metadataHash: string, strategyAddress: string, deadline: string,
 *           trialStart: string, trialEnd: string, resolutionDeadline: string }} draft
 * @param {{ signer: import('ethers').Signer, account: string }} wallet
 * @returns {Promise<string>} address of the new CampusMarket
 */
export async function publishDraft(draft, { signer, account }) {
  const marketFactory = await assertCanPublish(draft, { signer, account });
  return web3Service.createMarket(marketFactory, signer, {
    metadataHash: draft.metadataHash,
    strategy: draft.strategyAddress,
    deadline: toSeconds(draft.deadline),
    trialStart: toSeconds(draft.trialStart),
    trialEnd: toSeconds(draft.trialEnd),
    resolutionDeadline: toSeconds(draft.resolutionDeadline),
  });
}
