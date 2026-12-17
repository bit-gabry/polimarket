import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { marketService } from '../services/marketService';
import { useMarketEvents } from '../contexts/SocketContext';
import { MARKET_STATES, MARKET_OUTCOMES } from '../config/constants';
import { CAT_LABEL } from '../config/categories';
import { MarketStateBadge } from '../components/markets/MarketStateBadge';
import { OracleAttestModal } from '../components/modals/OracleAttestModal';
import { OracleCancelModal } from '../components/modals/OracleCancelModal';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Alert } from '../components/common/Alert';
import { Spinner } from '../components/common/Spinner';
import { formatBasisPoints, formatWeiToEth } from '../utils/formatters';
import { computeMarketOdds } from '../domain/market';
import { formatDate } from '../utils/dateUtils';
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  SearchIcon,
  ShieldIcon,
} from '../components/common/Icons';

const REQUIRED_SIGNATURES = 3;
const CANCEL_QUORUM = 2;

function QuorumSegments({
  votes,
  required = REQUIRED_SIGNATURES,
  partialClass = 'bg-brand-500',
  reachedClass = 'bg-favor',
}) {
  const filled = Math.min(votes, required);
  const reached = votes >= required;

  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: required }, (_, idx) => (
        <span
          key={idx}
          className={`h-1.5 flex-1 rounded-pill transition-all ${
            idx < filled ? (reached ? reachedClass : partialClass) : 'bg-surface-subtle'
          }`}
        />
      ))}
    </div>
  );
}

export function OraclePage() {
  const [markets, setMarkets] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedMarket, setSelectedMarket] = useState(null);
  const [selectedCancelMarket, setSelectedCancelMarket] = useState(null);
  const [openCancelMenuId, setOpenCancelMenuId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // silent: live refresh without the loading spinner
  const loadMarkets = async ({ silent = false } = {}) => {
    try {
      if (!silent) {
        setIsLoading(true);
        setError(null);
      }
      const data = await marketService.getOracleMarkets();
      setMarkets(Array.isArray(data) ? data : data?.markets || []);
    } catch (err) {
      if (!silent) setError(err.message || 'Impossibile caricare le prove da valutare.');
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    loadMarkets();
  }, []);

  // markets closing, new attestations and resolutions appear without a manual refresh
  useMarketEvents(() => loadMarkets({ silent: true }), {
    types: ['market:stateChanged', 'oracle:attested', 'oracle:cancelVoted'],
  });

  useEffect(() => {
    if (openCancelMenuId == null) return undefined;
    const closeOnOutside = (event) => {
      if (!event.target.closest?.('[data-cancel-menu]')) setOpenCancelMenuId(null);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpenCancelMenuId(null);
    };
    document.addEventListener('mousedown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [openCancelMenuId]);

  const allPending = markets.filter((m) => m.state === MARKET_STATES.PENDING);
  const allDone = markets.filter(
    (m) => m.state === MARKET_STATES.RESOLVED || m.state === MARKET_STATES.CANCELLED
  );
  const query = searchQuery.trim().toLowerCase();
  const matchesSearch = (m) =>
    !query || `${m.title || ''} ${m.description || ''}`.toLowerCase().includes(query);
  const pending = allPending.filter(matchesSearch);
  const done = allDone.filter(matchesSearch);

  return (
    <div className="max-w-[1120px] mx-auto">
      <div className="mb-6">
        <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-brand-500 mb-1">
          Comitato di Verifica PoliBa
        </div>
        <h1 className="font-display text-[30px] font-bold tracking-tight text-primary">
          Oracle
        </h1>
      </div>

      {error && (
        <Alert variant="warning" title="Connessione backend non attiva" className="mb-5">
          {error}
        </Alert>
      )}

      {isLoading ? (
        <div className="py-20 flex justify-center">
          <Spinner size="lg" className="text-brand-500" />
        </div>
      ) : (
        <>
          <label
            className="mb-6 flex items-center gap-2 h-[44px] px-3.5 border border-line border-b-2 rounded-control bg-surface text-ink-3 focus-within:border-brand-500 focus-within:text-ink transition-all duration-200"
            title="Cerca mercati"
          >
            <SearchIcon className="w-4 h-4 flex-none" />
            <input
              type="text"
              placeholder="Cerca mercati…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Cerca mercati"
              className="flex-1 border-none bg-transparent text-ink text-sm min-w-0 placeholder:text-ink-3 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Cancella ricerca"
                className="flex h-6 w-6 flex-none items-center justify-center rounded-full text-ink-3 hover:bg-surface-subtle hover:text-ink transition-colors text-[13px] font-bold"
              >
                ×
              </button>
            )}
          </label>

          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-ink-3">
              Da valutare
            </div>
            <span className="font-mono text-[11.5px] font-bold text-ink-3">
              {pending.length} {pending.length === 1 ? 'mercato' : 'mercati'}
            </span>
          </div>

          {pending.length > 0 ? (
            <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2">
              {pending.map((m) => {
                const votes = m.attestationCount || 0;
                const cancelVotes = m.cancelVoteCount || 0;
                const quorumReached = votes >= 2;
                const canCancel = !m.hasAttested && !m.hasVotedCancel;
                const cancelMenuActive = cancelVotes > 0 || m.hasVotedCancel;
                const isCancelMenuOpen = openCancelMenuId === m.id;
                return (
                  <Card key={m.id} className="flex flex-col border-l-4 border-l-warn">
                    <div className="flex flex-1 flex-col gap-3.5 p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <MarketStateBadge state={m.state} winningOutcome={m.winningOutcome} />
                          <Badge variant="cat">{CAT_LABEL[m.category] || m.category || 'Generale'}</Badge>
                          {m.hasAttested && <Badge variant="success">Firma registrata</Badge>}
                          {m.hasVotedCancel && <Badge variant="danger">Voto annullamento</Badge>}
                        </div>

                        <div className="relative flex-none" data-cancel-menu>
                          <button
                            type="button"
                            aria-haspopup="menu"
                            aria-expanded={isCancelMenuOpen}
                            aria-label={`Voti annullamento: ${cancelVotes} su ${CANCEL_QUORUM}`}
                            title="Voti annullamento"
                            onClick={() => setOpenCancelMenuId(isCancelMenuOpen ? null : m.id)}
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-control border transition-colors ${
                              cancelMenuActive
                                ? 'border-against-border bg-against-light text-against'
                                : 'border-line bg-surface text-ink-3 hover:border-line-strong hover:text-ink'
                            }`}
                          >
                            <AlertTriangleIcon className="w-4 h-4" />
                          </button>

                          {isCancelMenuOpen && (
                            <div
                              role="menu"
                              aria-label="Voti annullamento"
                              className="absolute right-0 top-full z-20 mt-2 w-[260px] rounded-card border border-line border-b-2 bg-surface p-3.5 text-left shadow-lg"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-3">
                                  Voti annullamento
                                </span>
                                <span
                                  className={`font-mono text-[12px] font-bold ${
                                    cancelVotes >= CANCEL_QUORUM ? 'text-against' : 'text-ink-3'
                                  }`}
                                >
                                  {cancelVotes}/{CANCEL_QUORUM}
                                </span>
                              </div>
                              <div className="mt-2">
                                <QuorumSegments
                                  votes={cancelVotes}
                                  required={CANCEL_QUORUM}
                                  partialClass="bg-against"
                                  reachedClass="bg-against"
                                />
                              </div>
                              <p className="mt-2.5 text-[11.5px] leading-relaxed text-ink-3">
                                Il mercato viene annullato con {CANCEL_QUORUM} voti su 3.
                              </p>
                              <div className="mt-3 border-t border-line pt-3">
                                {m.hasVotedCancel ? (
                                  <p className="text-[12px] font-semibold text-against">
                                    Hai già votato per l&apos;annullamento.
                                  </p>
                                ) : m.hasAttested ? (
                                  <p className="text-[12px] font-semibold text-ink-3">
                                    Hai già attestato l&apos;esito.
                                  </p>
                                ) : (
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    icon={AlertTriangleIcon}
                                    className="w-full"
                                    onClick={() => {
                                      setOpenCancelMenuId(null);
                                      setSelectedCancelMarket(m);
                                    }}
                                  >
                                    Vota annullamento
                                  </Button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      <h3 className="font-display text-[17px] font-bold leading-[1.32] tracking-tight text-ink line-clamp-2">
                        {m.title}
                      </h3>

                      {m.description && (
                        <p className="line-clamp-2 text-[13px] leading-relaxed text-ink-2">
                          {m.description}
                        </p>
                      )}

                      <div className="grid grid-cols-2 gap-2 text-[12px]">
                        <div className="rounded-control border border-line bg-canvas px-3 py-2">
                          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-3">
                            Soglia obiettivo
                          </div>
                          <div className="mt-0.5 font-bold text-ink">
                            ≥ {formatBasisPoints(m.targetThreshold)}
                          </div>
                        </div>
                        <div className="rounded-control border border-line bg-canvas px-3 py-2">
                          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-3">
                            Scadenza verifica
                          </div>
                          <div className="mt-0.5 font-bold text-ink">
                            {formatDate(m.resolutionDeadline)}
                          </div>
                        </div>
                        <div className="rounded-control border border-line bg-canvas px-3 py-2">
                          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-3">
                            Pool
                          </div>
                          <div className="mt-0.5 font-mono font-bold text-ink">
                            {formatWeiToEth(m.totalPool || '0', 4)} ETH
                          </div>
                        </div>
                        <div className="rounded-control border border-line bg-canvas px-3 py-2">
                          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-3">
                            Partecipanti
                          </div>
                          <div className="mt-0.5 font-mono font-bold text-ink">
                            {m.participants || 0}
                          </div>
                        </div>
                      </div>

                      <div className="mt-auto space-y-2.5">
                        <div className="rounded-control border border-line bg-canvas px-3 py-2.5">
                          <div className="flex items-center justify-between gap-2 text-[12px]">
                            <span className="font-semibold text-ink-2">Firme raccolte</span>
                            <span className={`font-mono font-bold ${quorumReached ? 'text-favor' : 'text-brand-500'}`}>
                              {votes}/{REQUIRED_SIGNATURES}
                            </span>
                          </div>
                          <div className="mt-2">
                            <QuorumSegments votes={votes} />
                          </div>
                        </div>

                        <Button
                          variant="primary"
                          size="sm"
                          icon={ShieldIcon}
                          disabled={!canCancel}
                          onClick={() => setSelectedMarket(m)}
                          className="w-full"
                        >
                          {m.hasAttested
                            ? 'Attestato'
                            : m.hasVotedCancel
                            ? 'Voto annullamento'
                            : 'Valuta esito'}
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <div className="mb-8 py-12 px-5 text-center bg-surface border border-line border-b-2 rounded-card">
              <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-favor-light text-favor border border-favor-border">
                <CheckCircleIcon className="w-5 h-5" />
              </span>
              <b className="block font-display text-[17px] text-primary mb-1">
                {allPending.length === 0 ? 'Nessuna prova in attesa' : 'Nessun mercato trovato'}
              </b>
              <span className="text-[13.5px] text-ink-3">
                {allPending.length === 0
                  ? 'Tutte le prove concluse sono già state valutate.'
                  : 'Nessun mercato in attesa corrisponde alla ricerca.'}
              </span>
            </div>
          )}

          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-ink-3">
              Storico esiti
            </div>
            <span className="font-mono text-[11.5px] font-bold text-ink-3">
              {done.length} {done.length === 1 ? 'esito' : 'esiti'}
            </span>
          </div>

          {done.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {done.map((m) => {
                const isResolved = m.state === MARKET_STATES.RESOLVED;
                const outcomeInFavor = m.winningOutcome === MARKET_OUTCOMES.IN_FAVOR;
                const { pctYes } = computeMarketOdds(m);
                const accentClass = isResolved
                  ? outcomeInFavor
                    ? 'border-l-favor'
                    : 'border-l-against'
                  : 'border-l-line-strong';
                const outcomeColorClass = isResolved
                  ? outcomeInFavor
                    ? 'border-favor-border bg-favor-light text-favor'
                    : 'border-against-border bg-against-light text-against'
                  : 'border-line bg-surface-subtle text-ink-3';
                const outcomeTextClass = isResolved
                  ? outcomeInFavor
                    ? 'text-favor'
                    : 'text-against'
                  : 'text-ink-3';

                return (
                  <Card key={m.id} hover className={`border-l-4 ${accentClass}`}>
                    <div className="flex h-full flex-col gap-3.5 p-5">
                      <div className="flex items-start gap-3">
                        <span
                          className={`flex h-11 w-11 flex-none items-center justify-center rounded-control border font-display text-[16px] font-bold ${outcomeColorClass}`}
                        >
                          {isResolved ? (outcomeInFavor ? 'Sì' : 'No') : '-'}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <MarketStateBadge state={m.state} winningOutcome={m.winningOutcome} />
                            <Badge variant="cat">{CAT_LABEL[m.category] || m.category || 'Generale'}</Badge>
                          </div>
                          <Link
                            to={`/markets/${m.id}`}
                            className="mt-1 block font-display text-[16px] font-bold leading-[1.3] tracking-tight text-ink hover:text-primary transition-colors line-clamp-2"
                          >
                            {m.title}
                          </Link>
                        </div>
                      </div>

                      <div className={`text-[12px] font-bold ${outcomeTextClass}`}>
                        {isResolved
                          ? `Esito definitivo: ${outcomeInFavor ? 'Sì' : 'No'}`
                          : 'Mercato annullato'}
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between items-baseline font-mono text-[12px] font-bold">
                          <span className="text-favor">{pctYes}% Sì</span>
                          <span className="text-against">{100 - pctYes}% No</span>
                        </div>
                        <div className="flex w-full h-2 rounded-pill border border-line overflow-hidden">
                          <div
                            className="h-full bg-favor transition-all duration-500"
                            style={{ width: `${pctYes}%` }}
                          />
                          <div
                            className="h-full bg-against transition-all duration-500"
                            style={{ width: `${100 - pctYes}%` }}
                          />
                        </div>
                      </div>

                      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3 text-[12px]">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-3">
                          <span className="font-mono font-bold text-ink">
                            {formatWeiToEth(m.totalPool || '0', 4)} ETH
                          </span>
                          <span className="font-mono">{m.participants || 0} partecipanti</span>
                          <span className="font-mono">{formatDate(m.resolutionDeadline)}</span>
                        </div>
                        <Link
                          to={`/markets/${m.id}`}
                          className="inline-flex flex-none items-center gap-1 font-bold text-brand-500 hover:text-brand-700 transition-colors"
                        >
                          Apri
                          <ArrowRightIcon className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <div className="py-12 px-5 text-center bg-surface border border-line border-b-2 rounded-card">
              <b className="block font-display text-[17px] text-primary mb-1">
                {allDone.length === 0 ? 'Nessuno storico' : 'Nessun esito trovato'}
              </b>
              <span className="text-[13.5px] text-ink-3">
                {allDone.length === 0
                  ? 'Le attestazioni completate compariranno qui.'
                  : 'Nessun esito corrisponde alla ricerca.'}
              </span>
            </div>
          )}
        </>
      )}

      <OracleAttestModal
        market={selectedMarket}
        isOpen={!!selectedMarket}
        onClose={() => setSelectedMarket(null)}
        onAttested={loadMarkets}
      />

      <OracleCancelModal
        market={selectedCancelMarket}
        isOpen={!!selectedCancelMarket}
        onClose={() => setSelectedCancelMarket(null)}
        onVoted={loadMarkets}
      />
    </div>
  );
}
