import React, { useState, useEffect } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useWeb3 } from '../contexts/Web3Context';
import { useSocket } from '../contexts/SocketContext';
import { marketService } from '../services/marketService';
import { CAT_LABEL } from '../config/categories';
import { MARKET_STATES } from '../config/constants';
import { MarketStateBadge } from '../components/markets/MarketStateBadge';
import { StakeWidget } from '../components/markets/StakeWidget';
import { MarketProbabilityChart } from '../components/charts/MarketProbabilityChart';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Alert } from '../components/common/Alert';
import { Spinner } from '../components/common/Spinner';
import { formatWeiToEth, formatBasisPoints, formatEthAddress } from '../utils/formatters';
import { formatDate } from '../utils/dateUtils';
import { ArrowLeftIcon } from '../components/common/Icons';

const TIMEFRAMES = ['6H', '1G', '1S', 'MAX'];

export function MarketDetailPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { account } = useWeb3();
  const { socket, subscribeToMarket, unsubscribeFromMarket } = useSocket();

  const initialSide = searchParams.get('side') === 'no' ? 'no' : 'yes';

  const [market, setMarket] = useState(null);
  const [stakes, setStakes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [timeframe, setTimeframe] = useState('1G');
  const [activeTab, setActiveTab] = useState('stakes');

  const loadMarket = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await marketService.getMarketById(id);
      setMarket(data);
      if (Array.isArray(data?.stakes)) {
        setStakes(data.stakes);
      }
    } catch (err) {
      setError(err.message || 'Impossibile recuperare i dettagli del mercato.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadMarket();
  }, [id]);

  useEffect(() => {
    subscribeToMarket(id);

    if (socket) {
      socket.on('odds:updated', (payload) => {
        if (payload.marketId === id) {
          setMarket((prev) => (prev ? { ...prev, ...payload } : prev));
        }
      });
      socket.on('market:stateChanged', (payload) => {
        if (payload.marketId === id) {
          setMarket((prev) => (prev ? { ...prev, current_state: payload.newState } : prev));
        }
      });
    }

    return () => {
      unsubscribeFromMarket(id);
      if (socket) {
        socket.off('odds:updated');
        socket.off('market:stateChanged');
      }
    };
  }, [id, socket, subscribeToMarket, unsubscribeFromMarket]);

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

  const favorEth = parseFloat(formatWeiToEth(market.total_in_favor || '0')) || 0;
  const againstEth = parseFloat(formatWeiToEth(market.total_against || '0')) || 0;
  const sumEth = favorEth + againstEth;
  const pctYes = sumEth > 0 ? Math.round((favorEth / sumEth) * 100) : 50;
  const totalEth = formatWeiToEth(market.total_pool || '0', 2);

  const isCreator =
    account && market.creator_address && account.toLowerCase() === market.creator_address.toLowerCase();
  const isOracle =
    account &&
    Array.isArray(market.oracles) &&
    market.oracles.some((o) => (typeof o === 'string' ? o : o.addr)?.toLowerCase() === account.toLowerCase());

  const oracleVotes = (market.oracle_votes_favor || 0) + (market.oracle_votes_against || 0);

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
          <MarketStateBadge state={market.current_state} />
          <Badge variant="cat">{CAT_LABEL[market.category] || market.category || 'Campus'}</Badge>
          <span>
            <b className="font-mono text-ink">{totalEth} ETH</b> volume
          </span>
          <span>
            <b className="font-mono text-ink">{market.participants_count ?? stakes.length}</b> partecipanti
          </span>
          <span>
            {market.current_state === MARKET_STATES.OPEN ? 'Chiusura puntate ' : 'Prova '}
            <b className="text-ink">
              {market.current_state === MARKET_STATES.OPEN
                ? formatDate(market.deadline)
                : `${formatDate(market.trial_start)} → ${formatDate(market.trial_end)}`}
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

            <MarketProbabilityChart history={market.history || []} currentPctYes={pctYes} />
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
                        <tr key={s.tx_hash || idx}>
                          <td className="py-3 px-[18px] font-mono text-ink-2">
                            {s.user_email || formatEthAddress(s.user_address)}
                          </td>
                          <td className="py-3 px-[18px]">
                            <Badge variant={s.position === 0 ? 'open' : 'resolved-no'}>
                              {s.position === 0 ? 'Sì' : 'No'}
                            </Badge>
                          </td>
                          <td className="py-3 px-[18px] text-right font-mono">
                            {formatWeiToEth(s.amount || '0', 2)} ETH
                          </td>
                          <td className="py-3 px-[18px] text-ink-2">{formatDate(s.created_at)}</td>
                          <td className="py-3 px-[18px] text-right font-mono text-ink-3">
                            {formatEthAddress(s.tx_hash)}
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
                  L&apos;esito diventa definitivo con 2 firme su 3 entro il {formatDate(market.resolution_deadline)}.
                </p>
              </div>
            )}

            {activeTab === 'details' && (
              <div className="grid grid-cols-1 sm:grid-cols-[195px_1fr] divide-y divide-line text-[13.5px]">
                <div className="px-[18px] py-3 text-ink-2">Descrizione</div>
                <div className="px-[18px] py-3 font-semibold text-ink">{market.description || '—'}</div>
                <div className="px-[18px] py-3 text-ink-2">Soglia obiettivo</div>
                <div className="px-[18px] py-3 font-mono font-semibold text-ink">
                  ≥ {formatBasisPoints(market.target_threshold)}
                </div>
                <div className="px-[18px] py-3 text-ink-2">Chiusura puntate</div>
                <div className="px-[18px] py-3 font-semibold text-ink">{formatDate(market.deadline)}</div>
                <div className="px-[18px] py-3 text-ink-2">Finestra di prova</div>
                <div className="px-[18px] py-3 font-semibold text-ink">
                  {formatDate(market.trial_start)} → {formatDate(market.trial_end)}
                </div>
                <div className="px-[18px] py-3 text-ink-2">Scadenza esito</div>
                <div className="px-[18px] py-3 font-semibold text-ink">{formatDate(market.resolution_deadline)}</div>
                <div className="px-[18px] py-3 text-ink-2">Contratto</div>
                <div className="px-[18px] py-3 font-mono font-semibold text-ink">
                  {formatEthAddress(market.contract_address, 10, 8) || 'Non distribuito'}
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
