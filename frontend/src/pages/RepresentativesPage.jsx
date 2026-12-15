import React, { useCallback, useEffect, useState } from 'react';
import { JsonRpcProvider } from 'ethers';
import { Link } from 'react-router-dom';
import { marketService } from '../services/marketService';
import { configService } from '../services/configService';
import { web3Service } from '../services/web3Service';
import { useWeb3 } from '../contexts/Web3Context';
import { useToast } from '../contexts/ToastContext';
import { NETWORKS } from '../config/constants';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Alert } from '../components/common/Alert';
import { Spinner } from '../components/common/Spinner';
import { formatEthAddress } from '../utils/formatters';
import { ArrowLeftIcon, ShieldIcon } from '../components/common/Icons';
import { formatAppError } from '../utils/errorMessages';

/**
 * Oracle page: the accounts registered as representatives are approved by
 * adding their paired wallet to the MarketFactory whitelist
 * (setRepresentativeStatus). The factory accepts the call from its admin or
 * from a member of the oracle registry.
 */
export function RepresentativesPage() {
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
          .map(async (r) => [r.walletAddress.toLowerCase(), await factory.isWhitelistedRepresentative(r.walletAddress)])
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

  const toApprove = representatives.filter((r) => r.walletAddress && !whitelisted[r.walletAddress.toLowerCase()]);
  const approved = representatives.filter((r) => r.walletAddress && whitelisted[r.walletAddress.toLowerCase()]);
  const withoutWallet = representatives.filter((r) => !r.walletAddress);

  const row = (rep, action) => (
    <div key={rep.id} className="flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-4">
      <div className="flex-1 min-w-0">
        <div className="font-display font-bold text-[16px] text-ink truncate">
          {rep.firstName} {rep.lastName}
        </div>
        <div className="text-[13px] text-ink-2 mt-0.5 truncate">
          {rep.email} · matricola {rep.studentId} · {rep.department}
        </div>
      </div>
      <span className="font-mono text-xs text-ink-3 flex-none">
        {rep.walletAddress ? formatEthAddress(rep.walletAddress) : 'nessun wallet'}
      </span>
      <div className="flex-none">{action}</div>
    </div>
  );

  const canSign = !!account && isOracleWallet === true;

  return (
    <div className="max-w-[1020px] mx-auto">
      <div className="mb-5">
        <Link to="/oracle" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 hover:text-ink mb-2">
          <ArrowLeftIcon /> Torna alle prove da valutare
        </Link>
        <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-brand-500 mb-1">
          Comitato di Verifica PoliBa
        </div>
        <h1 className="font-display text-[30px] font-bold tracking-tight text-primary">Rappresentanti</h1>
        <p className="text-ink-2 text-[14.5px] mt-1">
          Approva gli account registrati come rappresentanti: il loro wallet viene aggiunto alla whitelist della
          MarketFactory e potranno creare proposte.
        </p>
      </div>

      {!account && (
        <Alert variant="warning" title="Wallet non collegato" className="mb-5">
          Per approvare un rappresentante serve la firma del wallet dell’oracle.{' '}
          <button type="button" className="font-bold underline" onClick={() => connectWallet()}>
            Collega il wallet
          </button>
        </Alert>
      )}
      {account && isOracleWallet === false && (
        <Alert variant="warning" title="Wallet non autorizzato" className="mb-5">
          Il wallet {formatEthAddress(account)} non fa parte del registro oracle della MarketFactory: la transazione
          verrebbe rifiutata.
        </Alert>
      )}
      {error && (
        <Alert variant="warning" title="Errore di caricamento" className="mb-5">
          {error}
        </Alert>
      )}

      {isLoading ? (
        <div className="py-20 flex justify-center">
          <Spinner size="lg" className="text-brand-500" />
        </div>
      ) : (
        <>
          <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-ink-3 mb-3">
            Da approvare ({toApprove.length})
          </div>
          {toApprove.length > 0 ? (
            <Card className="divide-y divide-line mb-7">
              {toApprove.map((rep) =>
                row(
                  rep,
                  <Button
                    variant="primary"
                    size="sm"
                    icon={ShieldIcon}
                    disabled={!canSign}
                    isLoading={pendingId === rep.id}
                    onClick={() => handleToggle(rep, true)}
                  >
                    Approva
                  </Button>
                )
              )}
            </Card>
          ) : (
            <div className="py-10 px-5 text-center text-ink-3 bg-surface border border-line border-b-2 rounded-card mb-7">
              <b className="block font-display text-[17px] text-primary mb-1">Nessun rappresentante da approvare</b>
              <span>I nuovi account registrati come rappresentanti compariranno qui.</span>
            </div>
          )}

          <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-ink-3 mb-3">
            Abilitati ({approved.length})
          </div>
          {approved.length > 0 ? (
            <Card className="divide-y divide-line mb-7">
              {approved.map((rep) =>
                row(
                  rep,
                  <div className="flex items-center gap-2.5">
                    <Badge variant="success">Abilitato</Badge>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!canSign}
                      isLoading={pendingId === rep.id}
                      onClick={() => handleToggle(rep, false)}
                    >
                      Revoca
                    </Button>
                  </div>
                )
              )}
            </Card>
          ) : (
            <div className="py-10 px-5 text-center text-ink-3 bg-surface border border-line border-b-2 rounded-card mb-7">
              <b className="block font-display text-[17px] text-primary mb-1">Nessun rappresentante abilitato</b>
            </div>
          )}

          {withoutWallet.length > 0 && (
            <>
              <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-ink-3 mb-3">
                Senza wallet collegato ({withoutWallet.length})
              </div>
              <Card className="divide-y divide-line">
                {withoutWallet.map((rep) => row(rep, <Badge variant="neutral">In attesa del wallet</Badge>))}
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}
