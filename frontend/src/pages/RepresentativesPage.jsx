import React from 'react';
import { Link } from 'react-router-dom';
import { useRepresentatives } from '../hooks/useRepresentatives';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Alert } from '../components/common/Alert';
import { Spinner } from '../components/common/Spinner';
import { formatEthAddress } from '../utils/formatters';
import { ArrowLeftIcon, ShieldIcon } from '../components/common/Icons';

/**
 * Oracle page: the accounts registered as representatives are approved by
 * adding their paired wallet to the MarketFactory whitelist
 * (setRepresentativeStatus). The factory accepts the call from its admin or
 * from a member of the oracle registry.
 */
export function RepresentativesPage() {
  const {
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
  } = useRepresentatives();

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
