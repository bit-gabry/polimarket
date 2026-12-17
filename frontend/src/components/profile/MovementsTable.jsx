import React from 'react';
import { Link } from 'react-router-dom';
import { MARKET_STATES } from '../../config/constants';
import { Badge } from '../common/Badge';
import { TxHash } from '../common/TxHash';
import { formatWeiToEth } from '../../utils/formatters';
import { formatDate } from '../../utils/dateUtils';
import { ProfileEmptyState } from './ProfileEmptyState';
import { TrendingUpIcon } from '../common/Icons';

export function MovementsTable({ movements }) {
  if (movements.length === 0) {
    return (
      <ProfileEmptyState
        icon={TrendingUpIcon}
        title="Nessun movimento"
        description="Le tue puntate e riscossioni compariranno qui."
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-surface-subtle border-b border-line font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
            <th className="text-left py-2.5 px-[18px]">Data</th>
            <th className="text-left py-2.5 px-[18px]">Tipo</th>
            <th className="text-left py-2.5 px-[18px]">Mercato</th>
            <th className="text-right py-2.5 px-[18px]">Importo</th>
            <th className="text-left py-2.5 px-[18px]">Tx</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line text-[13.5px]">
          {movements.map((m) => {
            const isStake = m.type === 'STAKE';
            const label = isStake
              ? `Puntata ${m.outcome === 'IN_FAVOR' ? 'Sì' : 'No'}`
              : m.marketState === MARKET_STATES.CANCELLED
              ? 'Rimborso'
              : 'Vincita';
            const variant = isStake ? (m.outcome === 'IN_FAVOR' ? 'open' : 'resolved-no') : 'cat';
            return (
              <tr key={`${m.type}-${m.txHash}`} className="hover:bg-canvas">
                <td className="py-3 px-[18px] text-ink-3 whitespace-nowrap">{formatDate(m.blockTime)}</td>
                <td className="py-3 px-[18px]">
                  <Badge variant={variant}>{label}</Badge>
                </td>
                <td className="py-3 px-[18px]">
                  <Link to={`/markets/${m.marketId}`} className="font-bold text-ink hover:text-primary">
                    {m.marketTitle}
                  </Link>
                </td>
                <td className={`py-3 px-[18px] text-right font-mono whitespace-nowrap ${isStake ? 'text-ink' : 'text-favor'}`}>
                  {isStake ? '−' : '+'}
                  {formatWeiToEth(m.amount, 4)} ETH
                </td>
                <td className="py-3 px-[18px]">
                  <TxHash hash={m.txHash} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
