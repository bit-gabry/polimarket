import React from 'react';
import { formatDate } from '../../../utils/dateUtils';

export function MarketAttestationsTab({ oracleVotes, resolutionDeadline }) {
  return (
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
        L&apos;esito diventa definitivo con 2 firme su 3 entro il {formatDate(resolutionDeadline)}.
      </p>
    </div>
  );
}
