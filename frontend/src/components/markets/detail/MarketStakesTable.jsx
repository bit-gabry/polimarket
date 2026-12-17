import React from 'react';
import { formatEthAddress, formatWeiToEth } from '../../../utils/formatters';
import { formatDate } from '../../../utils/dateUtils';
import { Badge } from '../../common/Badge';

export function MarketStakesTable({
  stakes,
  showUser = true,
  emptyMessage = 'No bets recorded so far for this proposal.',
}) {
  if (stakes.length === 0) {
    return (
      <div className="p-8 text-center text-sm text-ink-3">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-surface-subtle border-b border-line font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
            {showUser && <th className="text-left py-2.5 px-[18px]">User</th>}
            <th className="text-left py-2.5 px-[18px]">Side</th>
            <th className="text-right py-2.5 px-[18px]">Amount</th>
            <th className="text-left py-2.5 px-[18px]">Time</th>
            <th className="text-right py-2.5 px-[18px]">Tx</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line text-[13.5px]">
          {stakes.map((s, idx) => (
            <tr key={s.txHash || idx}>
              {showUser && (
                <td className="py-3 px-[18px] font-mono text-ink-2">
                  {s.userEmail || formatEthAddress(s.userAddress)}
                </td>
              )}
              <td className="py-3 px-[18px]">
                <Badge variant={s.outcome === 'IN_FAVOR' ? 'open' : 'resolved-no'}>
                  {s.outcome === 'IN_FAVOR' ? 'Yes' : 'No'}
                </Badge>
              </td>
              <td className="py-3 px-[18px] text-right font-mono">
                {formatWeiToEth(s.amount || '0', 2)} ETH
              </td>
              <td className="py-3 px-[18px] text-ink-2">{formatDate(s.blockTime)}</td>
              <td className="py-3 px-[18px] text-right font-mono text-ink-3">
                {formatEthAddress(s.txHash)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
