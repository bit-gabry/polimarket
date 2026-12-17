import React from 'react';
import { MarketCard } from '../markets/MarketCard';
import { Card } from '../common/Card';
import { ShieldIcon } from '../common/Icons';

export function CreateMarketSidebar({ previewMarket, distribution }) {
  return (
    <div className="sticky top-[136px] space-y-4">
      <div>
        <div className="flex items-center gap-2 mb-2">
          <span className="w-2 h-2 rounded-full bg-favor" aria-hidden="true" />
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-brand-500">
            Anteprima Card Live
          </span>
        </div>
        <MarketCard market={previewMarket} isPreview />
      </div>

      <Card className="p-[18px]">
        <div className="flex items-center gap-2.5 mb-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-control bg-primary-soft text-primary border border-primary-border flex-none">
            <ShieldIcon className="w-4 h-4" />
          </span>
          <h3 className="font-display text-[16.5px] font-bold text-primary">Parametri rete</h3>
        </div>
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
        <p className="text-xs text-ink-3 mt-2 pt-2.5 border-t border-line">
          I parametri vengono salvati nei metadati del mercato alla pubblicazione.
        </p>
      </Card>
    </div>
  );
}
