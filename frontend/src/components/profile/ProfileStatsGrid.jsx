import React from 'react';
import { Card } from '../common/Card';

export function ProfileStatsGrid({ walletBalance, activeCount, closedCount }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
      <Card className="p-[18px]">
        <div className="text-[13px] font-semibold text-ink-2">Saldo wallet associato</div>
        <div className="font-display text-2xl font-bold text-primary mt-1">
          {walletBalance} <span className="font-mono text-[13.5px] font-bold">ETH</span>
        </div>
        <div className="text-xs text-ink-3 mt-1">Wallet collegato all&apos;account</div>
      </Card>

      <Card className="p-[18px]">
        <div className="text-[13px] font-semibold text-ink-2">Posizioni attive</div>
        <div className="font-display text-2xl font-bold text-primary mt-1">
          {activeCount}
        </div>
        <div className="text-xs text-ink-3 mt-1">Mercati aperti o in verifica</div>
      </Card>

      <Card className="p-[18px]">
        <div className="text-[13px] font-semibold text-ink-2">Posizioni chiuse</div>
        <div className="font-display text-2xl font-bold text-primary mt-1">
          {closedCount}
        </div>
        <div className="text-xs text-ink-3 mt-1">Mercati risolti o annullati</div>
      </Card>
    </div>
  );
}
