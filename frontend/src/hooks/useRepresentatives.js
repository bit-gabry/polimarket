import { useState, useEffect, useCallback } from 'react';
import { JsonRpcProvider } from 'ethers';
import { marketService } from '../services/marketService';
import { configService } from '../services/configService';
import { web3Service } from '../services/web3Service';
import { useWeb3 } from '../contexts/Web3Context';
import { useToast } from '../contexts/ToastContext';
import { NETWORKS } from '../config/constants';
import { formatAppError } from '../utils/errorMessages';

/**
 * Loads registered representatives, reconciles their on-chain whitelist status,
 * checks whether the active wallet belongs to the oracle registry, and toggles status.
 */
export function useRepresentatives() {
  const { account, signer, provider, connectWallet } = useWeb3();
  const { showToast } = useToast();

  const [representatives, setRepresentatives] = useState([]);
  const [whitelisted, setWhitelisted] = useState({}); // lowercase wallet -> bool
  const [isOracleWallet, setIsOracleWallet] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pendingId, setPendingId] = useState(null);

  const load = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const [{ representatives: reps = [] }, { marketFactory }] = await Promise.all([
        marketService.getRepresentatives(),
        configService.get(),
      ]);
      setRepresentatives(reps);
      if (!marketFactory) throw new Error('Indirizzo della MarketFactory non disponibile dal backend.');

      // the on-chain whitelist is the source of truth, not the database
      const reader = provider ?? new JsonRpcProvider(NETWORKS.HARDHAT.rpcUrl);
      const factory = web3Service.getFactoryContract(marketFactory, reader);
      const entries = await Promise.all(
        reps
          .filter((r) => r.walletAddress)
          .map(async (r) => [
            r.walletAddress.toLowerCase(),
            await factory.isWhitelistedRepresentative(r.walletAddress),
          ])
      );
      setWhitelisted(Object.fromEntries(entries));

      if (account) {
        const registry = await factory.getOracleRegistry();
        setIsOracleWallet(registry.some((a) => a.toLowerCase() === account.toLowerCase()));
      } else {
        setIsOracleWallet(null);
      }
    } catch (err) {
      setError(formatAppError(err, 'Impossibile caricare i rappresentanti.'));
    } finally {
      setIsLoading(false);
    }
  }, [account, provider]);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggle = async (rep, enable) => {
    if (!signer || !account) {
      showToast('Collega il wallet dell’oracle per firmare la transazione.');
      return;
    }
    setPendingId(rep.id);
    try {
      const { marketFactory } = await configService.get();
      await web3Service.setRepresentativeStatus(marketFactory, signer, rep.walletAddress, enable);
      setWhitelisted((prev) => ({ ...prev, [rep.walletAddress.toLowerCase()]: enable }));
      showToast(
        enable
          ? `${rep.firstName} ${rep.lastName} è ora abilitato a creare proposte`
          : `${rep.firstName} ${rep.lastName} non può più creare proposte`
      );
    } catch (err) {
      showToast(formatAppError(err, 'Transazione non riuscita.'));
    } finally {
      setPendingId(null);
    }
  };

  const toApprove = representatives.filter(
    (r) => r.walletAddress && !whitelisted[r.walletAddress.toLowerCase()]
  );
  const approved = representatives.filter(
    (r) => r.walletAddress && whitelisted[r.walletAddress.toLowerCase()]
  );
  const withoutWallet = representatives.filter((r) => !r.walletAddress);
  const canSign = !!account && isOracleWallet === true;

  return {
    account,
    connectWallet,
    isOracleWallet,
    isLoading,
    error,
    pendingId,
    canSign,
    toApprove,
    approved,
    withoutWallet,
    handleToggle,
  };
}
