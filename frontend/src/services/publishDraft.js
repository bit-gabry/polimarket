// Second half of a proposal: the representative's wallet deploys the market
// for a draft saved by the backend. The ingestion engine then links the new
// contract to the draft through the metadata hash.
import { configService } from './configService';
import { web3Service } from './web3Service';

const toSeconds = (value) => Math.floor(new Date(value).getTime() / 1000);

/**
 * @param {{ metadataHash: string, strategyAddress: string, deadline: string,
 *           trialStart: string, trialEnd: string, resolutionDeadline: string }} draft
 * @param {{ signer: import('ethers').Signer, account: string }} wallet
 * @returns {Promise<string>} address of the new CampusMarket
 */
export async function publishDraft(draft, { signer, account }) {
  if (!signer || !account) {
    throw new Error('Collega il wallet del rappresentante per firmare la pubblicazione.');
  }
  const { marketFactory } = await configService.get();
  if (!marketFactory) throw new Error('Indirizzo della MarketFactory non disponibile dal backend.');

  const factory = web3Service.getFactoryContract(marketFactory, signer);
  if (!(await factory.isWhitelistedRepresentative(account))) {
    throw new Error(
      'Questo wallet non è abilitato come rappresentante on-chain: chiedi all’amministrazione di abilitarlo.'
    );
  }
  if (toSeconds(draft.deadline) <= Math.floor(Date.now() / 1000)) {
    throw new Error('La chiusura delle puntate è già passata: crea una nuova proposta.');
  }

  return web3Service.createMarket(marketFactory, signer, {
    metadataHash: draft.metadataHash,
    strategy: draft.strategyAddress,
    deadline: toSeconds(draft.deadline),
    trialStart: toSeconds(draft.trialStart),
    trialEnd: toSeconds(draft.trialEnd),
    resolutionDeadline: toSeconds(draft.resolutionDeadline),
  });
}
