import React from 'react';

const STATS = [
  ['Saldo wallet associato', 'ETH', "Wallet collegato all'account"],
  ['Posizioni attive', null, 'Mercati aperti o in verifica'],
  ['Posizioni chiuse', null, 'Mercati risolti o annullati'],
];

export function ProfileStatsGrid({ walletBalance, activeCount, closedCount }) {
  const values = [walletBalance, activeCount, closedCount];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-line border border-line border-b-2 rounded-card overflow-hidden">
      {STATS.map(([label, unit, hint], index) => (
        <div key={label} className="bg-surface px-5 py-4 flex flex-col gap-0.5">
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
            {label}
          </span>
          <span className="font-display text-[24px] font-bold tracking-tight text-primary leading-tight">
            {values[index]}
            {unit && (
              <span className="font-mono text-[13px] font-bold text-ink-2 ml-1.5">{unit}</span>
            )}
          </span>
          <span className="text-xs text-ink-3">{hint}</span>
        </div>
      ))}
    </div>
  );
}
