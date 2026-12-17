import React from 'react';
import { buildProbabilityHistory } from '../../../utils/marketHistory';
import { MarketProbabilityChart } from '../../charts/MarketProbabilityChart';
import { Card } from '../../common/Card';

const TIMEFRAMES = ['6H', '1D', '1W', 'MAX'];

export function MarketProbabilityCard({ stakes, timeframe, onChangeTimeframe, pctYes }) {
  return (
    <Card className="pt-4 pb-3.5">
      <div className="flex items-center justify-between gap-3 px-[18px] pb-4 flex-wrap">
        <div className="inline-flex border border-line rounded-control bg-canvas p-[3px] gap-[3px]">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => onChangeTimeframe(tf)}
              className={`px-3 py-1 rounded-sub font-mono text-xs font-bold transition-colors ${
                timeframe === tf ? 'bg-primary text-surface' : 'text-ink-2 hover:text-ink'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 text-[13.5px] text-ink-2 font-semibold">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-favor" />
            Yes <b className="font-mono text-ink">{pctYes}%</b>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-against" />
            No <b className="font-mono text-ink">{100 - pctYes}%</b>
          </span>
        </div>
      </div>

      <MarketProbabilityChart history={buildProbabilityHistory(stakes, timeframe)} currentPctYes={pctYes} />
    </Card>
  );
}
