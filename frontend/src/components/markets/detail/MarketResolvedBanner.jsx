import React from 'react';
import { MARKET_OUTCOMES } from '../../../config/constants';
import { formatBasisPoints } from '../../../utils/formatters';
import { CheckCircleIcon } from '../../common/Icons';

export function MarketResolvedBanner({ market }) {
  const isYes = market.winningOutcome === MARKET_OUTCOMES.IN_FAVOR;
  const isNo = market.winningOutcome === MARKET_OUTCOMES.AGAINST;
  if (!isYes && !isNo) return null;

  const outcomeLabel = isYes ? 'Sì' : 'No';
  const containerClass = isYes
    ? 'bg-favor-light border-favor-border border-l-favor'
    : 'bg-against-light border-against-border border-l-against';
  const iconClass = isYes ? 'bg-favor text-surface' : 'bg-against text-surface';
  const eyebrowClass = isYes ? 'text-favor-dark' : 'text-against-dark';
  const outcomeClass = isYes ? 'text-favor' : 'text-against';
  const pillClass = isYes
    ? 'bg-surface text-favor border-favor-border'
    : 'bg-surface text-against border-against-border';
  const scoreClass = isYes ? 'bg-favor text-surface' : 'bg-against text-surface';

  return (
    <section
      aria-label={`Esito definitivo: ${outcomeLabel}`}
      className={`mb-5 flex items-center gap-4 rounded-card border border-l-4 border-b-2 px-5 py-4 sm:px-6 sm:py-5 ${containerClass}`}
    >
      <div
        className={`hidden sm:flex h-12 w-12 flex-none items-center justify-center rounded-full shadow-sm ${iconClass}`}
      >
        <CheckCircleIcon className="w-6 h-6" />
      </div>

      <div className="min-w-0 flex-1">
        <div className={`flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider ${eyebrowClass}`}>
          <CheckCircleIcon className="w-4 h-4 sm:hidden" />
          Esito definitivo
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-2">
          <h2 className="font-display text-[22px] sm:text-[25px] font-bold tracking-tight text-ink">
            Ha vinto <span className={outcomeClass}>{outcomeLabel}</span>
          </h2>
          <span
            className={`inline-flex items-center rounded-pill border px-2.5 py-0.5 font-mono text-[11px] font-bold ${pillClass}`}
          >
            Soglia {formatBasisPoints(market.targetThreshold)}
          </span>
        </div>
        <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">
          {isYes
            ? 'La sperimentazione ha raggiunto la soglia obiettivo: vincono le puntate su Sì.'
            : 'La sperimentazione non ha raggiunto la soglia obiettivo: vincono le puntate su No.'}
        </p>
      </div>

      <div
        aria-hidden="true"
        className={`hidden md:flex h-16 w-16 flex-none items-center justify-center rounded-card font-display text-[28px] font-bold tracking-tight shadow-sm ${scoreClass}`}
      >
        {outcomeLabel}
      </div>
    </section>
  );
}
