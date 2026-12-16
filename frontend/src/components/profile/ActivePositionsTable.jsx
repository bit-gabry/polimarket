import React from 'react';
import { Link } from 'react-router-dom';
import { MarketStateBadge } from '../markets/MarketStateBadge';
import { Badge } from '../common/Badge';
import { formatWeiToEth } from '../../utils/formatters';
import { positionSummary } from '../../domain/portfolio';

export function ActivePositionsTable({ positions }) {
  if (positions.length === 0) {
    return (
      <div className="py-12 px-5 text-center">
        <div className="font-bold text-primary">Nessuna posizione attiva</div>
        <p className="text-xs text-ink-3 mt-1">
          Esplora i mercati aperti per registrare la tua prossima previsione.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-surface-subtle border-b border-line font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
            <th className="text-left py-2.5 px-[18px]">Mercato</th>
            <th className="text-left py-2.5 px-[18px]">Stato</th>
            <th className="text-left py-2.5 px-[18px]">Lato</th>
            <th className="text-right py-2.5 px-[18px]">Puntata</th>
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
