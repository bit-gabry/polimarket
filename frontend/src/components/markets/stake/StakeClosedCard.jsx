import React from 'react';
import { MARKET_STATES, MARKET_OUTCOMES } from '../../../config/constants';
import { formatDate } from '../../../utils/dateUtils';
import { Card } from '../../common/Card';
import { Button } from '../../common/Button';

export function StakeClosedCard({ market }) {
  return (
    <Card className="sticky top-[136px] p-[18px]">
      <h3 className="font-display font-bold text-[17px] tracking-tight text-primary mb-1.5">
        Puntate chiuse
      </h3>
      <p className="text-[13px] text-ink-3 leading-relaxed mb-4">
        {market.state === MARKET_STATES.PENDING
          ? `La prova è in corso (${formatDate(market.trialStart)} → ${formatDate(market.trialEnd)}). Le puntate sono chiuse.`
          : market.state === MARKET_STATES.RESOLVED
          ? `Mercato risolto (${market.winningOutcome === MARKET_OUTCOMES.IN_FAVOR ? 'Sì' : 'No'}).`
          : 'Questo mercato è stato annullato.'}
      </p>
      <Button variant="primary" disabled className="w-full">
        {market.state === MARKET_STATES.CANCELLED ? 'Mercato annullato' : 'Puntate chiuse'}
      </Button>
    </Card>
  );
}
