import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { MarketStateBadge } from './MarketStateBadge';
import { SparklineChart } from '../charts/SparklineChart';
import { MARKET_STATES } from '../../config/constants';
import { CAT_LABEL } from '../../config/categories';
import { formatWeiToEth, formatBasisPoints, formatOddsMultiplier } from '../../utils/formatters';

export function MarketCard({ market, isPreview = false }) {
  const navigate = useNavigate();
  const {
    id,
    title,
    current_state,
    target_threshold,
    metric,
    thresholdLabel,
    total_in_favor = '0',
    total_against = '0',
    total_pool = '0',
    category = 'studio',
    history = [],
    resolved_outcome,
  } = market;

  const isLive = current_state === MARKET_STATES.OPEN;
  const favorEth = parseFloat(formatWeiToEth(total_in_favor)) || 0;
  const againstEth = parseFloat(formatWeiToEth(total_against)) || 0;
  const poolEth = formatWeiToEth(total_pool || '0', 2);
  const sum = favorEth + againstEth;
  const pctYes = sum > 0 ? Math.round((favorEth / sum) * 100) : 50;

  const multYes = formatOddsMultiplier(total_in_favor, total_pool);
  const multNo = formatOddsMultiplier(total_against, total_pool);

  const handleQuickSide = (e, side) => {
    e.preventDefault();
    e.stopPropagation();
    if (isPreview) return;
    navigate(`/markets/${id}?side=${side}`);
  };

  const cardInner = (
    <div className="flex flex-col gap-3 p-5 h-full">
      <div className="flex items-center justify-between gap-2 text-[12.5px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <MarketStateBadge state={current_state} />
          <Badge variant="cat">{CAT_LABEL[category] || category}</Badge>
        </div>
        <span className="font-mono text-xs font-bold text-ink bg-surface-subtle px-2.5 py-0.5 rounded-pill flex-none">
          {poolEth} ETH
        </span>
      </div>

      <h3 className="font-display text-[17px] font-bold leading-[1.32] tracking-tight text-ink group-hover:text-primary transition-colors line-clamp-2 min-h-[2.64em]">
        {title}
      </h3>

      <div className="text-[13px] font-medium text-ink-2 truncate">
        {metric
          ? `${metric} · ${thresholdLabel || ''}`
          : `Soglia obiettivo · ≥ ${formatBasisPoints(target_threshold)}`}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between text-[13px] font-mono font-bold">
          <span className="text-favor">{pctYes}% Sì</span>
          <span className="text-against">{100 - pctYes}% No</span>
        </div>
        <div className="w-full h-2 rounded-pill bg-against-light border border-against-border overflow-hidden">
          <div
            className="h-full bg-favor rounded-pill transition-all duration-500"
            style={{ width: `${pctYes}%` }}
          />
        </div>
      </div>

      <div className="py-0.5">
        <SparklineChart
          history={history}
          status={current_state}
          resolvedOutcome={resolved_outcome}
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5 mt-auto">
        <button
          type="button"
          onClick={(e) => handleQuickSide(e, 'yes')}
          className={`h-[42px] px-3 rounded-control flex items-center justify-between font-bold text-[13.5px] transition-all active:scale-[0.98] ${
            isLive
              ? 'bg-favor-light text-favor border border-favor-border border-b-2 hover:bg-favor hover:border-favor hover:text-surface'
              : 'bg-surface-subtle border border-line text-ink-3'
          }`}
        >
          <span>Sì</span>
          <span className="font-mono">{multYes}</span>
        </button>
        <button
          type="button"
          onClick={(e) => handleQuickSide(e, 'no')}
          className={`h-[42px] px-3 rounded-control flex items-center justify-between font-bold text-[13.5px] transition-all active:scale-[0.98] ${
            isLive
              ? 'bg-against-light text-against border border-against-border border-b-2 hover:bg-against hover:border-against hover:text-surface'
              : 'bg-surface-subtle border border-line text-ink-3'
          }`}
        >
          <span>No</span>
          <span className="font-mono">{multNo}</span>
        </button>
      </div>
    </div>
  );

  if (isPreview) {
    return <Card className="h-full">{cardInner}</Card>;
  }

  return (
    <Card hover className="h-full group">
      <Link to={`/markets/${id}`} className="block h-full">
        {cardInner}
      </Link>
    </Card>
  );
}
