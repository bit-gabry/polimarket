import React from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { MarketStateBadge } from './MarketStateBadge';
import { MarketOddsBar } from './MarketOddsBar';
import { formatWeiToEth, formatBasisPoints } from '../../utils/formatters';
import { formatTimeRemaining } from '../../utils/dateUtils';
import { ClockIcon } from '../common/Icons';

export function MarketCard({ market }) {
  const {
    id,
    title,
    current_state,
    target_threshold,
    deadline,
    total_in_favor = '0',
    total_against = '0',
    total_pool = '0',
    category = 'Campus',
  } = market;

  const totalEth = formatWeiToEth(total_pool || '0');
  const timeLeft = formatTimeRemaining(deadline);

  return (
    <Card hover className="flex flex-col justify-between h-full group p-5">
      <Link to={`/markets/${id}`} className="flex flex-col flex-1 gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <MarketStateBadge state={current_state} />
            <Badge variant="cat">{category}</Badge>
          </div>
          <span className="font-mono text-xs font-bold text-ink bg-surface-subtle px-2.5 py-0.5 rounded-pill flex-none">
            {totalEth} ETH
          </span>
        </div>

        <h3 className="font-display text-[17px] font-bold leading-snug tracking-tight text-ink group-hover:text-primary transition-colors line-clamp-2 min-h-[2.64em]">
          {title}
        </h3>

        <div className="text-[13px] font-medium text-ink-2 truncate">
          Soglia obiettivo · <span className="font-mono font-bold text-ink">≥ {formatBasisPoints(target_threshold)}</span>
        </div>

        <MarketOddsBar
          favorAmount={total_in_favor}
          againstAmount={total_against}
          className="mt-auto pt-1"
        />
      </Link>

      <div className="pt-3 mt-3 border-t border-line flex items-center justify-between text-xs text-ink-3">
        <div className="flex items-center gap-1.5">
          <ClockIcon className="w-3.5 h-3.5" />
          <span>{timeLeft}</span>
        </div>
        <span className="font-mono font-semibold text-ink-2">Pool {totalEth} ETH</span>
      </div>
    </Card>
  );
}
