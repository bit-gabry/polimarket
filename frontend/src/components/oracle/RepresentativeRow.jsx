import React from 'react';
import { formatEthAddress } from '../../utils/formatters';

export function RepresentativeRow({ representative, action }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-4">
      <div className="flex-1 min-w-0">
        <div className="font-display font-bold text-[16px] text-ink truncate">
          {representative.firstName} {representative.lastName}
        </div>
        <div className="text-[13px] text-ink-2 mt-0.5 truncate">
          {representative.email} · matricola {representative.studentId} · {representative.department}
        </div>
      </div>
      <span className="font-mono text-xs text-ink-3 flex-none">
        {representative.walletAddress ? formatEthAddress(representative.walletAddress) : 'nessun wallet'}
      </span>
      <div className="flex-none">{action}</div>
    </div>
  );
}
