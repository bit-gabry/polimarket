import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { marketService } from '../services/marketService';
import { useMarketEvents } from '../contexts/SocketContext';
import { MARKET_STATES, MARKET_OUTCOMES } from '../config/constants';
import { MarketStateBadge } from '../components/markets/MarketStateBadge';
import { OracleAttestModal } from '../components/modals/OracleAttestModal';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Alert } from '../components/common/Alert';
import { Spinner } from '../components/common/Spinner';
import { formatBasisPoints } from '../utils/formatters';
import { formatDate } from '../utils/dateUtils';
import { ShieldIcon } from '../components/common/Icons';

export function OraclePage() {
  const [markets, setMarkets] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedMarket, setSelectedMarket] = useState(null);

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
    types: ['market:stateChanged', 'oracle:attested'],
  });

  const pending = markets.filter((m) => m.state === MARKET_STATES.PENDING);
  const done = markets.filter(
    (m) => m.state === MARKET_STATES.RESOLVED || m.state === MARKET_STATES.CANCELLED
  );

  return (
    <div className="max-w-[1020px] mx-auto">
      <div className="mb-5">
        <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-brand-500 mb-1">
          Comitato di Verifica PoliBa
        </div>
        <h1 className="font-display text-[30px] font-bold tracking-tight text-primary">
          Oracle
        </h1>
        <p className="text-ink-2 text-[14.5px] mt-1">
          Prove concluse in attesa di attestazione. Quorum richiesto 2 su 3
        </p>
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
          <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-ink-3 mb-3">
            Da valutare
          </div>

          {pending.length > 0 ? (
            <div className="flex flex-col gap-3 mb-7">
              {pending.map((m) => {
                const votes = m.attestationCount || 0;
                return (
                  <Card
                    key={m.id}
                    className="flex flex-col sm:flex-row sm:items-center gap-4 px-5 py-4"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-display font-bold text-[16.5px] text-ink truncate">
                        {m.title}
                      </div>
                      <div className="text-[13px] text-ink-2 mt-1">
                        Soglia ≥ {formatBasisPoints(m.targetThreshold)}, scadenza{' '}
                        {formatDate(m.resolutionDeadline)}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 flex-none">
                      <span className="font-mono text-xs font-bold px-3 py-1 rounded-pill bg-brand-50 text-brand-500 border border-brand-100">
                        {votes}/3 firme
                      </span>
                      <Button
                        variant="primary"
                        size="sm"
                        icon={ShieldIcon}
                        disabled={m.hasAttested}
                        onClick={() => setSelectedMarket(m)}
                      >
                        {m.hasAttested ? 'Attestato' : 'Valuta'}
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <div className="py-12 px-5 text-center text-ink-3 bg-surface border border-line border-b-2 rounded-card mb-7">
              <b className="block font-display text-[17px] text-primary mb-1">
                Nessuna prova in attesa
              </b>
              <span>Tutte le prove concluse sono già state valutate.</span>
            </div>
          )}

          <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-ink-3 mb-3">
            Storico esiti
          </div>

          {done.length > 0 ? (
            <Card className="divide-y divide-line">
              {done.map((m) => (
                <Link
                  key={m.id}
                  to={`/markets/${m.id}`}
                  className={`flex items-center gap-3.5 border-l-4 px-[18px] py-3.5 text-sm hover:bg-canvas transition-colors ${
                    m.state === MARKET_STATES.RESOLVED
                      ? m.winningOutcome === MARKET_OUTCOMES.IN_FAVOR
                        ? 'border-l-favor'
                        : 'border-l-against'
                      : 'border-l-transparent'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 flex-none items-center justify-center rounded-control border font-display text-[15px] font-bold ${
                      m.state === MARKET_STATES.RESOLVED
                        ? m.winningOutcome === MARKET_OUTCOMES.IN_FAVOR
                          ? 'border-favor-border bg-favor-light text-favor'
                          : 'border-against-border bg-against-light text-against'
                        : 'border-line bg-surface-subtle text-ink-3'
                    }`}
                  >
                    {m.state === MARKET_STATES.RESOLVED
                      ? m.winningOutcome === MARKET_OUTCOMES.IN_FAVOR
                        ? 'Sì'
                        : 'No'
                      : '-'}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold text-ink truncate">{m.title}</span>
                    <span
                      className={`mt-0.5 block text-[11.5px] font-bold ${
                        m.state === MARKET_STATES.RESOLVED
                          ? m.winningOutcome === MARKET_OUTCOMES.IN_FAVOR
                            ? 'text-favor'
                            : 'text-against'
                          : 'text-ink-3'
                      }`}
                    >
                      {m.state === MARKET_STATES.RESOLVED
                        ? `Esito definitivo: ${m.winningOutcome === MARKET_OUTCOMES.IN_FAVOR ? 'Sì' : 'No'}`
                        : 'Mercato annullato'}
                    </span>
                  </span>
                  <MarketStateBadge state={m.state} winningOutcome={m.winningOutcome} />
                  <span className="hidden sm:inline font-mono text-xs text-ink-3">
                    {formatDate(m.resolutionDeadline)}
                  </span>
                </Link>
              ))}
            </Card>
          ) : (
            <div className="py-12 px-5 text-center text-ink-3 bg-surface border border-line border-b-2 rounded-card">
              <b className="block font-display text-[17px] text-primary mb-1">Nessuno storico</b>
              <span>Le attestazioni completate compariranno qui.</span>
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
    </div>
  );
}
