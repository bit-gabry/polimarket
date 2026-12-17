import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { MarketStateBadge } from './MarketStateBadge';
import { SparklineChart } from '../charts/SparklineChart';
import { MARKET_STATES } from '../../config/constants';
import { CAT_LABEL } from '../../config/categories';
import { formatWeiToEth, formatBasisPoints } from '../../utils/formatters';
import { computeMarketOdds } from '../../domain/market';

export function MarketCard({ market, isPreview = false }) {
  const navigate = useNavigate();
  const {
    id,
    title,
    state,
    targetThreshold,
    metric,
    thresholdLabel,
    totalInFavor = '0',
    totalAgainst = '0',
    totalPool = '0',
    category = 'studio',
    history = [],
    winningOutcome,
  } = market;

  const isLive = state === MARKET_STATES.OPEN;
  const poolEth = formatWeiToEth(totalPool || '0', 2);
  const { pctYes, multYes, multNo } = computeMarketOdds({
    totalInFavor,
    totalAgainst,
    totalPool,
  });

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
          <MarketStateBadge state={state} winningOutcome={winningOutcome} />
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
          ? `${metric}: ${thresholdLabel || ''}`
          : `Target threshold ≥ ${formatBasisPoints(targetThreshold)}`}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between text-[13px] font-mono font-bold">
          <span className="text-favor">{pctYes}% Yes</span>
          <span className="text-against">{100 - pctYes}% No</span>
        </div>
        <div className="flex w-full h-2 rounded-pill border border-line overflow-hidden">
          <div
            className="h-full bg-favor transition-all duration-500"
            style={{ width: `${pctYes}%` }}
          />
          <div
            className="h-full bg-against transition-all duration-500"
            style={{ width: `${100 - pctYes}%` }}
          />
        </div>
      </div>

      <div className="py-0.5">
        <SparklineChart
          history={history}
          status={state}
          resolvedOutcome={winningOutcome}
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
          <span>Yes</span>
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
