import React, { useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useWeb3 } from '../contexts/Web3Context';
import { useAuth } from '../contexts/AuthContext';
import { useMarketDetail } from '../hooks/useMarketDetail';
import { StakeWidget } from '../components/markets/StakeWidget';
import { MarketDetailHeader } from '../components/markets/detail/MarketDetailHeader';
import { MarketUserPositionCard } from '../components/markets/detail/MarketUserPositionCard';
import { MarketProbabilityCard } from '../components/markets/detail/MarketProbabilityCard';
import { MarketStakesTable } from '../components/markets/detail/MarketStakesTable';
import { MarketAttestationsCard } from '../components/markets/detail/MarketAttestationsCard';
import { MarketDetailsTab } from '../components/markets/detail/MarketDetailsTab';
import { Card } from '../components/common/Card';
import { Alert } from '../components/common/Alert';
import { Spinner } from '../components/common/Spinner';
import { formatWeiToEth } from '../utils/formatters';
import { MARKET_STATES } from '../config/constants';
import { ArrowLeftIcon } from '../components/common/Icons';
import { computeMarketOdds } from '../domain/market';
import { getPairedWallet } from '../domain/portfolio';

export function MarketDetailPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { account } = useWeb3();
  const { user, refreshProfile } = useAuth();
  const {
    market,
    stakes,
    attestations,
    isLoading,
    error,
    reloadMarket: loadMarket,
  } = useMarketDetail(id);

  const initialSide = searchParams.get('side') === 'no' ? 'no' : 'yes';

  const [timeframe, setTimeframe] = useState('1G');
  const [activeTab, setActiveTab] = useState('stakes');

  if (isLoading) {
    return (
      <div className="py-24 flex justify-center">
        <Spinner size="xl" className="text-brand-500" />
      </div>
    );
  }

  if (error || !market) {
    return (
      <div className="space-y-4">
        <Link
          to="/markets"
          className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink-2 px-3 py-1.5 rounded-control bg-surface border border-line border-b-2 hover:text-primary"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          Torna ai mercati
        </Link>
        <Alert variant="warning" title="Mercato non disponibile">
          {error || 'Proposta non trovata o backend non ancora collegato.'}
        </Alert>
      </div>
    );
  }

  const { pctYes } = computeMarketOdds(market);
  const totalEth = formatWeiToEth(market.totalPool || '0', 2);

  const isCreator =
    account && market.creatorAddress && account.toLowerCase() === market.creatorAddress.toLowerCase();
  const isOracle =
    account &&
    Array.isArray(market.oracles) &&
    market.oracles.some((o) => (typeof o === 'string' ? o : o.addr)?.toLowerCase() === account.toLowerCase());

  const isClosed =
    market.state === MARKET_STATES.PENDING ||
    market.state === MARKET_STATES.RESOLVED ||
    market.state === MARKET_STATES.CANCELLED;
  const pairedWallet = getPairedWallet(user);
  const myStakes = pairedWallet
    ? stakes.filter((s) => String(s.userAddress || '').toLowerCase() === pairedWallet.toLowerCase())
    : [];
  const myStakesEmptyMessage = pairedWallet
    ? 'Non hai ancora effettuato puntate su questo mercato.'
    : user
    ? 'Collega il wallet al tuo account per vedere le tue puntate.'
    : 'Accedi e collega il wallet per vedere le tue puntate.';

  return (
    <div>
      <MarketDetailHeader market={market} totalEth={totalEth} stakesCount={stakes.length} />

      <MarketUserPositionCard market={market} stakes={stakes} />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_376px] gap-[22px] items-start">
        <div className="space-y-5">
          <MarketProbabilityCard
            stakes={stakes}
            timeframe={timeframe}
            onChangeTimeframe={setTimeframe}
            pctYes={pctYes}
          />

          <Card>
            <div className="flex gap-1.5 px-4 border-b border-line overflow-x-auto">
              {[
                ['stakes', 'Puntate recenti'],
                ['my-stakes', 'Le mie puntate'],
                ['details', 'Dettagli'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`py-3 px-3.5 text-[13.5px] font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors ${
                    activeTab === key
                      ? 'text-brand-500 border-brand-500'
                      : 'text-ink-2 border-transparent hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeTab === 'stakes' && <MarketStakesTable stakes={stakes} />}

            {activeTab === 'my-stakes' && (
              <MarketStakesTable
                stakes={myStakes}
                showUser={false}
                emptyMessage={myStakesEmptyMessage}
              />
            )}

            {activeTab === 'details' && <MarketDetailsTab market={market} />}
          </Card>
        </div>

        <div className="space-y-5">
          <StakeWidget
            market={market}
            initialSide={initialSide}
            isCreator={isCreator}
            isOracle={isOracle}
            onStakeSuccess={() => {
              loadMarket();
              refreshProfile();
              window.setTimeout(() => refreshProfile(), 4000);
            }}
          />

          {isClosed && (
            <MarketAttestationsCard market={market} attestations={attestations} />
          )}
        </div>
      </div>
    </div>
  );
}
