import React from 'react';

export function MarketOddsBar({ favorAmount = '0', againstAmount = '0', className = '' }) {
  const favor = parseFloat(favorAmount) || 0;
  const against = parseFloat(againstAmount) || 0;
  const total = favor + against;

  const favorPct = total > 0 ? Math.round((favor / total) * 100) : 50;
  const againstPct = 100 - favorPct;

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex justify-between items-baseline font-mono text-[13px] font-bold">
        <span className="text-favor">{favorPct}% Yes</span>
        <span className="text-against">{againstPct}% No</span>
      </div>
      <div className="flex w-full h-2 rounded-pill border border-line overflow-hidden">
        <div
          className="h-full bg-favor transition-all duration-500"
          style={{ width: `${favorPct}%` }}
        />
        <div
          className="h-full bg-against transition-all duration-500"
          style={{ width: `${againstPct}%` }}
        />
      </div>
    </div>
  );
}
