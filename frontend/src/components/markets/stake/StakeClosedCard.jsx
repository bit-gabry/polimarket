import React from 'react';
import { MARKET_STATES, MARKET_OUTCOMES } from '../../../config/constants';
import { formatBasisPoints } from '../../../utils/formatters';
import { formatDate } from '../../../utils/dateUtils';
import { Card } from '../../common/Card';
import { Button } from '../../common/Button';
import { AlertTriangleIcon, CheckCircleIcon, ClockIcon } from '../../common/Icons';

export function StakeClosedCard({ market }) {
  if (market.state === MARKET_STATES.RESOLVED) {
    const isYes = market.winningOutcome === MARKET_OUTCOMES.IN_FAVOR;
    const isNo = market.winningOutcome === MARKET_OUTCOMES.AGAINST;

    if (isYes || isNo) {
      const outcomeLabel = isYes ? 'Sì' : 'No';
      const headerClass = isYes
        ? 'border-favor-border bg-favor-light'
        : 'border-against-border bg-against-light';
      const eyebrowClass = isYes ? 'text-favor-dark' : 'text-against-dark';
      const outcomeClass = isYes ? 'text-favor' : 'text-against';
      const pillClass = isYes
        ? 'bg-surface text-favor border-favor-border'
        : 'bg-surface text-against border-against-border';
      const solidClass = isYes ? 'bg-favor text-surface' : 'bg-against text-surface';

      return (
        <Card className="sticky top-[136px] overflow-hidden">
          <div className={`border-b px-[18px] py-4 ${headerClass}`}>
            <div className="flex items-start gap-3">
              <div
                className={`flex h-11 w-11 flex-none items-center justify-center rounded-full shadow-sm ${solidClass}`}
              >
                <CheckCircleIcon className="w-5 h-5" />
              </div>

              <div className="min-w-0 flex-1">
                <div className={`font-mono text-[11px] font-bold uppercase tracking-wider ${eyebrowClass}`}>
                  Esito definitivo
                </div>
                <h3 className="mt-1 font-display text-[22px] font-bold leading-tight tracking-tight text-ink">
                  Ha vinto <span className={outcomeClass}>{outcomeLabel}</span>
                </h3>
              </div>

              <div
                aria-hidden="true"
                className={`flex h-12 w-12 flex-none items-center justify-center rounded-card font-display text-[24px] font-bold tracking-tight shadow-sm ${solidClass}`}
              >
                {outcomeLabel}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-pill border px-2.5 py-0.5 font-mono text-[11px] font-bold ${pillClass}`}
              >
                Soglia {formatBasisPoints(market.targetThreshold)}
              </span>
            </div>

            <p className="mt-3 text-[13px] leading-relaxed text-ink-2">
              {isYes
                ? 'La sperimentazione ha raggiunto la soglia obiettivo: vincono le puntate su Sì.'
                : 'La sperimentazione non ha raggiunto la soglia obiettivo: vincono le puntate su No.'}
            </p>
          </div>

          <div className="p-[18px]">
            <Button variant="primary" disabled className="w-full">
              Mercato concluso
            </Button>
          </div>
        </Card>
      );
    }
  }

  if (market.state === MARKET_STATES.PENDING) {
    return (
      <Card className="sticky top-[136px] overflow-hidden">
        <div className="border-b border-warn-border bg-warn-light px-[18px] py-4">
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-warn">
            <ClockIcon className="w-4 h-4" />
            Prova in corso
          </div>
          <h3 className="mt-1 font-display text-[20px] font-bold tracking-tight text-primary">
            Puntate chiuse
          </h3>
        </div>
        <div className="p-[18px]">
          <p className="text-[13px] leading-relaxed text-ink-2">
            La sperimentazione è in corso dal {formatDate(market.trialStart)} al {formatDate(market.trialEnd)}. Le puntate sono chiuse e l&apos;esito sarà definito al termine della prova.
          </p>
          <Button variant="primary" disabled className="w-full mt-4">
            Puntate chiuse
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="sticky top-[136px] overflow-hidden">
      <div className="border-b border-line bg-surface-subtle px-[18px] py-4">
        <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
          <AlertTriangleIcon className="w-4 h-4" />
          Mercato annullato
        </div>
        <h3 className="mt-1 font-display text-[20px] font-bold tracking-tight text-primary">
          Puntate chiuse
        </h3>
      </div>
      <div className="p-[18px]">
        <p className="text-[13px] leading-relaxed text-ink-2">
          {market.cancelReason
            ? `Questo mercato è stato annullato: ${market.cancelReason}.`
            : 'Questo mercato è stato annullato. Le puntate possono essere rimborsate.'}
        </p>
        <Button variant="primary" disabled className="w-full mt-4">
          Mercato annullato
        </Button>
      </div>
    </Card>
  );
}
