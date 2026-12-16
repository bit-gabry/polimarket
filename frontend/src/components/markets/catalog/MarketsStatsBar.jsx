import React from 'react';
import { formatWeiToEth } from '../../../utils/formatters';

export function MarketsStatsBar({ totalVolumeWei, openCount, totalParticipants }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 bg-surface border border-line border-b-2 rounded-card mb-5 overflow-hidden">
      <div className="px-5 py-3.5 border-b sm:border-b-0 sm:border-r border-line flex flex-col gap-0.5">
        <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
          Volume totale in gioco
        </span>
        <div className="flex items-baseline gap-2.5">
          <span className="font-display text-[23px] font-bold tracking-tight text-primary">
            {formatWeiToEth(totalVolumeWei.toString(), 2)} ETH
          </span>
        </div>
      </div>
      <div className="px-5 py-3.5 border-b sm:border-b-0 sm:border-r border-line flex flex-col gap-0.5">
        <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
          Mercati attivi
        </span>
        <div className="flex items-baseline gap-2.5">
          <span className="font-display text-[23px] font-bold tracking-tight text-primary">
            {openCount}
          </span>
        </div>
      </div>
      <div className="px-5 py-3.5 flex flex-col gap-0.5">
        <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
          Partecipanti campus
        </span>
        <div className="flex items-baseline gap-2.5">
          <span className="font-display text-[23px] font-bold tracking-tight text-primary">
            {totalParticipants}
          </span>
        </div>
      </div>
    </div>
  );
}
