import React from 'react';
import { MarketStateBadge } from '../markets/MarketStateBadge';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { TxHash } from '../common/TxHash';
import { formatWeiToEth } from '../../utils/formatters';
import { formatDate } from '../../utils/dateUtils';
import { hasEntitlement, resolveClosedPositionDisplay } from '../../domain/portfolio';
import { ProfileEmptyState } from './ProfileEmptyState';
import { ClockIcon } from '../common/Icons';

export function ClosedPositionsTable({
  positions,
  localClaims,
  movements,
  claimingId,
  onClaim,
}) {
  if (positions.length === 0) {
    return (
      <ProfileEmptyState
        icon={ClockIcon}
        title="No history available"
        description="Resolved or cancelled markets you participated in will appear here."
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
            <th className="text-left py-2.5 px-[18px]">Date</th>
            <th className="text-right py-2.5 px-[18px]">Amount</th>
            <th className="text-left py-2.5 px-[18px]">Tx</th>
            <th className="text-right py-2.5 px-[18px]">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line text-[13.5px]">
          {positions.map((position) => {
            const { claim, amount, txHash } = resolveClosedPositionDisplay(
              position,
              localClaims,
              movements
            );
            return (
              <tr key={position.marketId} className="hover:bg-canvas">
                <td className="py-3 px-[18px] font-bold text-ink">{position.title}</td>
                <td className="py-3 px-[18px]">
                  <MarketStateBadge state={position.state} winningOutcome={position.winningOutcome} />
                </td>
                <td className="py-3 px-[18px] text-ink-3">{formatDate(position.resolutionDeadline)}</td>
                <td className="py-3 px-[18px] text-right font-mono">
                  {amount ? `${formatWeiToEth(amount, 4)} ETH` : '-'}
                </td>
                <td className="py-3 px-[18px]">
                  {txHash ? <TxHash hash={txHash} /> : <span className="text-ink-3">-</span>}
                </td>
                <td className="py-3 px-[18px] text-right">
                  {claim ? (
                    <Badge variant="cat">Claimed</Badge>
                  ) : !hasEntitlement(position) ? (
                    <Badge variant="resolved-no">Lost</Badge>
                  ) : (
                    <Button
                      size="sm"
                      variant="favor"
                      isLoading={claimingId === position.marketId}
                      onClick={() => onClaim(position)}
                    >
                      Claim
                    </Button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
