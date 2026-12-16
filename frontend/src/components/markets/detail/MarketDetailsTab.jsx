import React from 'react';
import { formatBasisPoints, formatEthAddress } from '../../../utils/formatters';
import { formatDate } from '../../../utils/dateUtils';
import { MetadataIntegrity } from '../MetadataIntegrity';

export function MarketDetailsTab({ market }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[195px_1fr] divide-y divide-line text-[13.5px]">
      <div className="px-[18px] py-3 text-ink-2">Descrizione</div>
      <div className="px-[18px] py-3 font-semibold text-ink">{market.description || '-'}</div>
      <div className="px-[18px] py-3 text-ink-2">Soglia obiettivo</div>
      <div className="px-[18px] py-3 font-mono font-semibold text-ink">
        ≥ {formatBasisPoints(market.targetThreshold)}
      </div>
      <div className="px-[18px] py-3 text-ink-2">Chiusura puntate</div>
      <div className="px-[18px] py-3 font-semibold text-ink">{formatDate(market.deadline)}</div>
      <div className="px-[18px] py-3 text-ink-2">Finestra di prova</div>
      <div className="px-[18px] py-3 font-semibold text-ink">
        {formatDate(market.trialStart)} → {formatDate(market.trialEnd)}
      </div>
      <div className="px-[18px] py-3 text-ink-2">Scadenza esito</div>
      <div className="px-[18px] py-3 font-semibold text-ink">{formatDate(market.resolutionDeadline)}</div>
      <div className="px-[18px] py-3 text-ink-2">Contratto</div>
      <div className="px-[18px] py-3 font-mono font-semibold text-ink">
        {formatEthAddress(market.contractAddress, 10, 8) || 'Non distribuito'}
      </div>
      <div className="px-[18px] py-3 text-ink-2">Integrità del testo</div>
      <div className="px-[18px] py-3">
        <MetadataIntegrity market={market} />
      </div>
    </div>
  );
}
