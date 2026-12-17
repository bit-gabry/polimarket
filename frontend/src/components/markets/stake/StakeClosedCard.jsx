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
      const outcomeLabel = isYes ? 'Yes' : 'No';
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
        <Card className="overflow-hidden">
          <div className={`border-b px-[18px] py-4 ${headerClass}`}>
            <div className="flex items-start gap-3">
              <div
                className={`flex h-11 w-11 flex-none items-center justify-center rounded-full shadow-sm ${solidClass}`}
              >
                <CheckCircleIcon className="w-5 h-5" />
              </div>

              <div className="min-w-0 flex-1">
                <div className={`font-mono text-[11px] font-bold uppercase tracking-wider ${eyebrowClass}`}>
                  Final outcome
                </div>
                <h3 className="mt-1 font-display text-[22px] font-bold leading-tight tracking-tight text-ink">
                  <span className={outcomeClass}>{outcomeLabel}</span> won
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
                Threshold {formatBasisPoints(market.targetThreshold)}
              </span>
            </div>

            <p className="mt-3 text-[13px] leading-relaxed text-ink-2">
              {isYes
                ? 'The trial reached the target threshold: bets on Yes win.'
                : 'The trial did not reach the target threshold: bets on No win.'}
            </p>
          </div>

          <div className="p-[18px]">
            <Button variant="primary" disabled className="w-full">
              Market closed
            </Button>
          </div>
        </Card>
      );
    }
  }

  if (market.state === MARKET_STATES.PENDING) {
    return (
      <Card className="overflow-hidden">
        <div className="border-b border-warn-border bg-warn-light px-[18px] py-4">
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-warn">
            <ClockIcon className="w-4 h-4" />
            Trial in progress
          </div>
          <h3 className="mt-1 font-display text-[20px] font-bold tracking-tight text-primary">
            Betting closed
          </h3>
        </div>
        <div className="p-[18px]">
          <p className="text-[13px] leading-relaxed text-ink-2">
            The trial is running from {formatDate(market.trialStart)} to {formatDate(market.trialEnd)}. Betting is closed and the outcome will be determined at the end of the trial.
          </p>
          <Button variant="primary" disabled className="w-full mt-4">
            Betting closed
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-line bg-surface-subtle px-[18px] py-4">
        <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
          <AlertTriangleIcon className="w-4 h-4" />
          Market cancelled
        </div>
        <h3 className="mt-1 font-display text-[20px] font-bold tracking-tight text-primary">
          Betting closed
        </h3>
      </div>
      <div className="p-[18px]">
        <p className="text-[13px] leading-relaxed text-ink-2">
          {market.cancelReason
            ? `This market has been cancelled: ${market.cancelReason}.`
            : 'This market has been cancelled. Bets can be refunded.'}
        </p>
        <Button variant="primary" disabled className="w-full mt-4">
          Market cancelled
        </Button>
      </div>
    </Card>
  );
}
