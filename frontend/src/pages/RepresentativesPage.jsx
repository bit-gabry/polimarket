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
    { label: 'Representatives', value: toApprove.length + approved.length + withoutWallet.length },
    { label: 'To approve', value: toApprove.length },
    { label: 'Enabled', value: approved.length },
    { label: 'No wallet', value: withoutWallet.length },
  ];

  return (
    <div className="max-w-[1020px] mx-auto">
      <div className="mb-5">
        <Link to="/oracle" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 hover:text-ink mb-2">
          <ArrowLeftIcon /> Back to trials to evaluate
        </Link>
        <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-brand-500 mb-1">
          PoliBa Verification Committee
        </div>
        <h1 className="font-display text-[30px] font-bold tracking-tight text-primary">Representatives</h1>
      </div>

      {!account && (
        <Alert variant="warning" title="Wallet not connected" className="mb-5">
          Approving a representative requires the oracle wallet signature.{' '}
          <button type="button" className="font-bold underline" onClick={() => connectWallet()}>
            Connect wallet
          </button>
        </Alert>
      )}
      {account && isOracleWallet === false && (
        <Alert variant="warning" title="Wallet not authorized" className="mb-5">
          The wallet {formatEthAddress(account)} is not part of the MarketFactory oracle registry: the transaction
          would be rejected.
        </Alert>
      )}
      {error && (
        <Alert variant="warning" title="Loading error" className="mb-5">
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
            title="To approve"
            items={toApprove}
            emptyTitle="No representatives to approve"
            emptyDescription="New accounts registered as representatives will appear here."
            renderAction={(rep) => (
              <Button
                variant="primary"
                size="sm"
                icon={ShieldIcon}
                disabled={!canSign}
                isLoading={pendingId === rep.id}
                onClick={() => handleToggle(rep, true)}
              >
                Approve
              </Button>
            )}
          />

          <RepresentativesSection
            title="Enabled"
            items={approved}
            emptyTitle="No enabled representatives"
            renderAction={(rep) => (
              <div className="flex items-center gap-2.5">
                <Badge variant="success">Enabled</Badge>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!canSign}
                  isLoading={pendingId === rep.id}
                  onClick={() => handleToggle(rep, false)}
                >
                  Revoke
                </Button>
              </div>
            )}
          />

          {withoutWallet.length > 0 && (
            <RepresentativesSection
              title="No connected wallet"
              items={withoutWallet}
              className=""
              emptyTitle=""
              renderAction={() => <Badge variant="neutral">Waiting for wallet</Badge>}
            />
          )}
        </>
      )}
    </div>
  );
}
