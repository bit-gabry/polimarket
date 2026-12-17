import React from 'react';
import { Link } from 'react-router-dom';
import { CAT_LABEL } from '../../../config/categories';
import { MARKET_STATES } from '../../../config/constants';
import { formatDate } from '../../../utils/dateUtils';
import { MarketStateBadge } from '../MarketStateBadge';
import { Badge } from '../../common/Badge';
import { ArrowLeftIcon } from '../../common/Icons';

export function MarketDetailHeader({ market, totalEth, stakesCount }) {
  return (
    <div className="mb-5">
      <Link
        to="/markets"
        className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink-2 mb-3.5 px-3 py-1.5 rounded-control bg-surface border border-line border-b-2 hover:text-primary hover:border-line-strong transition-all"
      >
        <ArrowLeftIcon className="w-4 h-4" />
        Torna ai mercati
      </Link>

      <h1 className="font-display text-[28px] sm:text-[30px] font-bold tracking-tight leading-tight max-w-[820px] text-primary">
        {market.title}
      </h1>

      <div className="flex flex-wrap items-center gap-3.5 mt-3 text-[13.5px] text-ink-2">
        <MarketStateBadge state={market.state} winningOutcome={market.winningOutcome} />
        <Badge variant="cat">{CAT_LABEL[market.category] || market.category || 'Studio'}</Badge>
        <span>
          <b className="font-mono text-ink">{totalEth} ETH</b> volume
        </span>
        <span>
          <b className="font-mono text-ink">{market.participants ?? stakesCount}</b> partecipanti
        </span>
        <span>
          {market.state === MARKET_STATES.OPEN ? 'Chiusura puntate ' : 'Prova '}
          <b className="text-ink">
            {market.state === MARKET_STATES.OPEN
              ? formatDate(market.deadline)
              : `${formatDate(market.trialStart)} → ${formatDate(market.trialEnd)}`}
          </b>
        </span>
      </div>
    </div>
  );
}
