import React, { useState, useEffect } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useWeb3 } from '../contexts/Web3Context';
import { useSocket, useMarketEvents } from '../contexts/SocketContext';
import { marketService } from '../services/marketService';
import { CAT_LABEL } from '../config/categories';
import { MARKET_STATES } from '../config/constants';
import { MarketStateBadge } from '../components/markets/MarketStateBadge';
import { StakeWidget } from '../components/markets/StakeWidget';
import { MarketProbabilityChart } from '../components/charts/MarketProbabilityChart';
import { MetadataIntegrity } from '../components/markets/MetadataIntegrity';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Alert } from '../components/common/Alert';
import { Spinner } from '../components/common/Spinner';
import { formatWeiToEth, formatBasisPoints, formatEthAddress } from '../utils/formatters';
import { formatDate } from '../utils/dateUtils';
import { buildProbabilityHistory } from '../utils/marketHistory';
import { ArrowLeftIcon } from '../components/common/Icons';

const TIMEFRAMES = ['6H', '1G', '1S', 'MAX'];

export function MarketDetailPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { account } = useWeb3();
  const { socket, isConnected, subscribeToMarket, unsubscribeFromMarket } = useSocket();

  const initialSide = searchParams.get('side') === 'no' ? 'no' : 'yes';

  const [market, setMarket] = useState(null);
  const [stakes, setStakes] = useState([]);
  const [attestations, setAttestations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [timeframe, setTimeframe] = useState('1G');
  const [activeTab, setActiveTab] = useState('stakes');

  // silent: reload without the full-page spinner (live refresh)
  const loadMarket = async ({ silent = false } = {}) => {
    try {
      if (!silent) setIsLoading(true);
      setError(null);
      const data = await marketService.getMarketById(id);
      setMarket(data.market);
      if (Array.isArray(data?.stakes)) {
        setStakes(data.stakes);
      }
      if (Array.isArray(data?.attestations)) {
        setAttestations(data.attestations);
      }
    } catch (err) {
      if (!silent) setError(err.message || 'Impossibile recuperare i dettagli del mercato.');
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    loadMarket();
  }, [id]);

  // Room events update this page one by one (below); after a reconnection the
  // events sent while offline are lost, so the market is reloaded once.
  useMarketEvents((event) => {
    if (event === null) loadMarket({ silent: true });
  });

  useEffect(() => {
    if (!socket || !isConnected) return undefined;

    subscribeToMarket(id);

    // Socket.io rooms are per market: the payload is the event `data`, without
    // the envelope, so there is no marketId to filter on.
    const handleOddsUpdated = (payload) => {
      setMarket((prev) => (prev ? { ...prev, ...payload } : prev));
    };
    const handleStateChanged = (payload) => {
      setMarket((prev) => (prev ? { ...prev, ...payload } : prev));
    };
    // new rows for "Puntate recenti" and the quorum bar, without reloading
    const handleStakeConfirmed = (payload) => {
      const stake = { ...payload, blockTime: new Date().toISOString() };
      setStakes((prev) => (prev.some((s) => s.txHash && s.txHash === stake.txHash) ? prev : [stake, ...prev]));
    };
    const handleOracleAttested = (payload) => {
      setAttestations((prev) =>
        prev.some((a) => a.txHash && a.txHash === payload.txHash) ? prev : [...prev, payload]
      );
      setMarket((prev) => (prev ? { ...prev, attestationCount: payload.attestationCount } : prev));
    };

    socket.on('odds:updated', handleOddsUpdated);
    socket.on('market:stateChanged', handleStateChanged);
    socket.on('stake:confirmed', handleStakeConfirmed);
    socket.on('oracle:attested', handleOracleAttested);

    return () => {
      unsubscribeFromMarket(id);
      socket.off('odds:updated', handleOddsUpdated);
      socket.off('market:stateChanged', handleStateChanged);
      socket.off('stake:confirmed', handleStakeConfirmed);
      socket.off('oracle:attested', handleOracleAttested);
    };
  }, [id, socket, isConnected, subscribeToMarket, unsubscribeFromMarket]);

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

  const favorEth = parseFloat(formatWeiToEth(market.totalInFavor || '0')) || 0;
  const againstEth = parseFloat(formatWeiToEth(market.totalAgainst || '0')) || 0;
  const sumEth = favorEth + againstEth;
  const pctYes = sumEth > 0 ? Math.round((favorEth / sumEth) * 100) : 50;
  const totalEth = formatWeiToEth(market.totalPool || '0', 2);

  const isCreator =
    account && market.creatorAddress && account.toLowerCase() === market.creatorAddress.toLowerCase();
  const isOracle =
    account &&
    Array.isArray(market.oracles) &&
    market.oracles.some((o) => (typeof o === 'string' ? o : o.addr)?.toLowerCase() === account.toLowerCase());

  const oracleVotes = attestations.length;

  return (
    <div>
      <div className="mb-5">
        <Link
          to="/markets"
          className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink-2 mb-3.5 px-3 py-1.5 rounded-control bg-surface border border-line border-b-2 hover:text-primary hover:border-line-strong transition-all"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          Torna ai mercati
        </Link>

        <h1 className="font-display text-[28px] sm:text-[30px] font-bold tracking-tight leading-tight max-w-[820px] text-primary">
          {market.title}
        </h1>

        <div className="flex flex-wrap items-center gap-3.5 mt-3 text-[13.5px] text-ink-2">
          <MarketStateBadge state={market.state} />
          <Badge variant="cat">{CAT_LABEL[market.category] || market.category || 'Studio'}</Badge>
          <span>
            <b className="font-mono text-ink">{totalEth} ETH</b> volume
          </span>
          <span>
            <b className="font-mono text-ink">{market.participants ?? stakes.length}</b> partecipanti
          </span>
          <span>
            {market.state === MARKET_STATES.OPEN ? 'Chiusura puntate ' : 'Prova '}
            <b className="text-ink">
              {market.state === MARKET_STATES.OPEN
                ? formatDate(market.deadline)
                : `${formatDate(market.trialStart)} → ${formatDate(market.trialEnd)}`}
            </b>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_376px] gap-[22px] items-start">
        <div className="space-y-5">
          <Card className="pt-4 pb-3.5">
            <div className="flex items-center justify-between gap-3 px-[18px] pb-4 flex-wrap">
              <div className="inline-flex border border-line rounded-control bg-canvas p-[3px] gap-[3px]">
                {TIMEFRAMES.map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setTimeframe(tf)}
                    className={`px-3 py-1 rounded-sub font-mono text-xs font-bold transition-colors ${
                      timeframe === tf ? 'bg-primary text-surface' : 'text-ink-2 hover:text-ink'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-4 text-[13.5px] text-ink-2 font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-favor" />
                  Sì <b className="font-mono text-ink">{pctYes}%</b>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-against" />
                  No <b className="font-mono text-ink">{100 - pctYes}%</b>
                </span>
              </div>
            </div>

            <MarketProbabilityChart history={buildProbabilityHistory(stakes, timeframe)} currentPctYes={pctYes} />
          </Card>

          <Card>
            <div className="flex gap-1.5 px-4 border-b border-line overflow-x-auto">
              {[
                ['stakes', 'Puntate recenti'],
                ['attestations', 'Verifica esito'],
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

            {activeTab === 'stakes' && (
              stakes.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-surface-subtle border-b border-line font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
                        <th className="text-left py-2.5 px-[18px]">Utente</th>
                        <th className="text-left py-2.5 px-[18px]">Lato</th>
                        <th className="text-right py-2.5 px-[18px]">Importo</th>
                        <th className="text-left py-2.5 px-[18px]">Orario</th>
                        <th className="text-right py-2.5 px-[18px]">Tx</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line text-[13.5px]">
                      {stakes.map((s, idx) => (
                        <tr key={s.txHash || idx}>
                          <td className="py-3 px-[18px] font-mono text-ink-2">
                            {s.userEmail || formatEthAddress(s.userAddress)}
                          </td>
                          <td className="py-3 px-[18px]">
                            <Badge variant={s.outcome === 'IN_FAVOR' ? 'open' : 'resolved-no'}>
                              {s.outcome === 'IN_FAVOR' ? 'Sì' : 'No'}
                            </Badge>
                          </td>
                          <td className="py-3 px-[18px] text-right font-mono">
                            {formatWeiToEth(s.amount || '0', 2)} ETH
                          </td>
                          <td className="py-3 px-[18px] text-ink-2">{formatDate(s.blockTime)}</td>
                          <td className="py-3 px-[18px] text-right font-mono text-ink-3">
                            {formatEthAddress(s.txHash)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 text-center text-sm text-ink-3">
                  Nessuna puntata registrata finora per questa proposta.
                </div>
              )
            )}

            {activeTab === 'attestations' && (
              <div className="p-[18px] space-y-3">
                <div className="flex items-center gap-3 p-3 border border-line rounded-control bg-canvas text-[13.5px]">
                  <span className="font-bold">Quorum comitato</span>
                  <div className="flex-1 h-2 rounded-pill bg-surface-subtle border border-line overflow-hidden">
                    <div
                      className="h-full rounded-pill bg-brand-500 transition-all"
                      style={{ width: `${Math.min(100, (oracleVotes / 2) * 100)}%` }}
                    />
                  </div>
                  <span className="font-mono font-bold text-brand-500">{Math.min(2, oracleVotes)}/2</span>
                </div>
                <p className="text-xs text-ink-3">
                  L&apos;esito diventa definitivo con 2 firme su 3 entro il {formatDate(market.resolutionDeadline)}.
                </p>
              </div>
            )}

            {activeTab === 'details' && (
              <div className="grid grid-cols-1 sm:grid-cols-[195px_1fr] divide-y divide-line text-[13.5px]">
                <div className="px-[18px] py-3 text-ink-2">Descrizione</div>
                <div className="px-[18px] py-3 font-semibold text-ink">{market.description || '—'}</div>
                <div className="px-[18px] py-3 text-ink-2">Soglia obiettivo</div>
                <div className="px-[18px] py-3 font-mono font-semibold text-ink">
                  ≥ {formatBasisPoints(market.targetThreshold)}
                </div>
                <div className="px-[18px] py-3 text-ink-2">Chiusura puntate</div>
                <div className="px-[18px] py-3 font-semibold text-ink">{formatDate(market.deadline)}</div>
                <div className="px-[18px] py-3 text-ink-2">Finestra di prova</div>
                <div className="px-[18px] py-3 font-semibold text-ink">
                  {formatDate(market.trialStart)} → {formatDate(market.trialEnd)}
                </div>
                <div className="px-[18px] py-3 text-ink-2">Scadenza esito</div>
                <div className="px-[18px] py-3 font-semibold text-ink">{formatDate(market.resolutionDeadline)}</div>
                <div className="px-[18px] py-3 text-ink-2">Contratto</div>
                <div className="px-[18px] py-3 font-mono font-semibold text-ink">
                  {formatEthAddress(market.contractAddress, 10, 8) || 'Non distribuito'}
                </div>
                <div className="px-[18px] py-3 text-ink-2">Integrità del testo</div>
                <div className="px-[18px] py-3">
                  <MetadataIntegrity market={market} />
                </div>
              </div>
            )}
          </Card>
        </div>

        <StakeWidget
          market={market}
          initialSide={initialSide}
          isCreator={isCreator}
          isOracle={isOracle}
          onStakeSuccess={loadMarket}
        />
      </div>
    </div>
  );
}
