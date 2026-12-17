import React from 'react';
import { Badge } from '../common/Badge';
import { MARKET_STATES } from '../../config/constants';
import { resolveMarketStateBadge } from '../../domain/market';

export function MarketStateBadge({ state = MARKET_STATES.OPEN, winningOutcome = null, className = '' }) {
  const config = resolveMarketStateBadge(state, winningOutcome);

  return (
    <Badge variant={config.variant} className={className}>
      {config.label}
    </Badge>
  );
}
