import React from 'react';
import { formatEthAddress } from '../../utils/formatters';

export function RepresentativeRow({ representative, action }) {
  const initials = `${representative.firstName?.[0] || ''}${representative.lastName?.[0] || ''}`.toUpperCase() || '?';
  const fullName = `${representative.firstName || ''} ${representative.lastName || ''}`.trim() || representative.email;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 px-5 py-4 transition-colors hover:bg-canvas/60">
      <div className="flex items-center gap-3.5 flex-1 min-w-0">
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-primary-soft text-primary border border-primary-border font-display text-[14px] font-bold">
          {initials}
        </span>
        <div className="min-w-0">
          <div className="font-display font-bold text-[16px] text-ink truncate">
            {fullName}
          </div>
          <div className="text-[13px] text-ink-2 mt-0.5 truncate">
            {representative.email}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 font-mono text-[11.5px] text-ink-3">
            <span>Matricola {representative.studentId}</span>
            <span aria-hidden="true">·</span>
            <span>{representative.department}</span>
          </div>
        </div>
      </div>
      <span className="font-mono text-xs text-ink-2 bg-canvas border border-line rounded-control px-2.5 py-1 flex-none max-w-[220px] truncate">
        {representative.walletAddress ? formatEthAddress(representative.walletAddress) : 'nessun wallet'}
      </span>
      <div className="flex-none">{action}</div>
    </div>
  );
}
