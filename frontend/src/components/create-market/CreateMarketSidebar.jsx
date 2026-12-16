import React from 'react';
import { MarketCard } from '../markets/MarketCard';
import { Card } from '../common/Card';

export function CreateMarketSidebar({ previewMarket, distribution }) {
  return (
    <div className="sticky top-[136px] space-y-4">
      <div>
        <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-brand-500 mb-2">
          Anteprima Card Live
        </div>
        <MarketCard market={previewMarket} isPreview />
      </div>

      <Card className="p-[18px]">
        <h3 className="font-display text-[16.5px] font-bold text-primary mb-2.5">
          Parametri rete
        </h3>
        <div className="divide-y divide-line text-[13px]">
          <div className="flex justify-between py-2 text-ink-2">
            <span>Verifica esito</span>
            <b className="text-ink">Comitato PoliBa</b>
          </div>
          <div className="flex justify-between py-2 text-ink-2">
            <span>Quorum</span>
            <b className="text-ink">2 su 3</b>
          </div>
          <div className="flex justify-between py-2 text-ink-2">
            <span>Strategia</span>
            <b className="text-ink">{distribution}</b>
          </div>
        </div>
      </Card>
    </div>
  );
}
