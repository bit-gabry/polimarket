import React from 'react';
import { Link } from 'react-router-dom';
import { useRepresentatives } from '../hooks/useRepresentatives';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Alert } from '../components/common/Alert';
import { Spinner } from '../components/common/Spinner';
import { RepresentativesSection } from '../components/oracle/RepresentativesSection';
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

  const stats = [
    { label: 'Rappresentanti', value: toApprove.length + approved.length + withoutWallet.length },
    { label: 'Da approvare', value: toApprove.length },
    { label: 'Abilitati', value: approved.length },
    { label: 'Senza wallet', value: withoutWallet.length },
  ];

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
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-line border border-line border-b-2 rounded-card overflow-hidden mb-7">
            {stats.map((stat) => (
              <div key={stat.label} className="bg-surface px-5 py-3.5 flex flex-col gap-0.5">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
                  {stat.label}
                </span>
                <span className="font-display text-[23px] font-bold tracking-tight text-primary">
                  {stat.value}
                </span>
              </div>
            ))}
          </div>

          <RepresentativesSection
            title="Da approvare"
            items={toApprove}
            emptyTitle="Nessun rappresentante da approvare"
            emptyDescription="I nuovi account registrati come rappresentanti compariranno qui."
            renderAction={(rep) => (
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
            )}
          />

          <RepresentativesSection
            title="Abilitati"
            items={approved}
            emptyTitle="Nessun rappresentante abilitato"
            renderAction={(rep) => (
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
            )}
          />

          {withoutWallet.length > 0 && (
            <RepresentativesSection
              title="Senza wallet collegato"
              items={withoutWallet}
              className=""
              emptyTitle=""
              renderAction={() => <Badge variant="neutral">In attesa del wallet</Badge>}
            />
          )}
        </>
      )}
    </div>
  );
}
