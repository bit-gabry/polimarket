import React from 'react';
import { Badge } from '../common/Badge';
import { MARKET_STATES } from '../../config/constants';

export function MarketStateBadge({ state = MARKET_STATES.OPEN, className = '' }) {
  const configs = {
    [MARKET_STATES.OPEN]: { label: 'Aperto', variant: 'open' },
    [MARKET_STATES.PENDING]: { label: 'In attesa', variant: 'pending' },
    [MARKET_STATES.RESOLVED]: { label: 'Risolto', variant: 'resolved' },
    [MARKET_STATES.CANCELLED]: { label: 'Annullato', variant: 'cancelled' },
    [MARKET_STATES.DRAFT]: { label: 'Bozza', variant: 'draft' },
  };

  const config = configs[state] || { label: state, variant: 'neutral' };

  return (
    <Badge variant={config.variant} className={className}>
      {config.label}
    </Badge>
  );
}
