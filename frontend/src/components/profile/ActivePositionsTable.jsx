import React from 'react';
import { Link } from 'react-router-dom';
import { MarketStateBadge } from '../markets/MarketStateBadge';
import { Badge } from '../common/Badge';
import { formatWeiToEth } from '../../utils/formatters';
import { positionSummary } from '../../domain/portfolio';
import { ProfileEmptyState } from './ProfileEmptyState';
import { LayersIcon } from '../common/Icons';

export function ActivePositionsTable({ positions }) {
  if (positions.length === 0) {
    return (
      <ProfileEmptyState
        icon={LayersIcon}
        title="No active positions"
        description="Your active positions will appear here."
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-surface-subtle border-b border-line font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
            <th className="text-left py-2.5 px-[18px]">Market</th>
            <th className="text-left py-2.5 px-[18px]">Status</th>
            <th className="text-left py-2.5 px-[18px]">Side</th>
            <th className="text-right py-2.5 px-[18px]">Stake</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line text-[13.5px]">
          {positions.map((position) => {
            const summary = positionSummary(position);
            return (
              <tr key={position.marketId} className="hover:bg-canvas">
                <td className="py-3 px-[18px]">
                  <Link to={`/markets/${position.marketId}`} className="font-bold text-ink hover:text-primary">
                    {position.title}
                  </Link>
                </td>
                <td className="py-3 px-[18px]">
                  <MarketStateBadge state={position.state} />
                </td>
                <td className="py-3 px-[18px]">
                  <Badge variant={summary.variant}>{summary.label}</Badge>
                </td>
                <td className="py-3 px-[18px] text-right font-mono">
                  {formatWeiToEth(summary.amount, 3)} ETH
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
