import React from 'react';
import { MARKET_STATES } from '../../config/constants';
import { PALETTE } from '../../config/categories';

export function SparklineChart({ history = [], status = MARKET_STATES.OPEN, resolvedOutcome }) {
  // without a real history (the catalog API has none) draw nothing rather than a fake line
  if (history.length < 2) return null;
  const pts = history;
  const vals = pts.map((p) => Number(p.v ?? p.probability ?? 50));
  const w = 240;
  const h = 46;
  const padY = 5;
  const padR = 4;
  const min = Math.min(...vals, 30);
  const max = Math.max(...vals, 70);
  const range = max - min || 1;

  const toY = (v) => padY + (h - 2 * padY) * (1 - (v - min) / range);
  const line = vals
    .map((v, i) => `${((i / (vals.length - 1)) * (w - padR)).toFixed(1)},${toY(v).toFixed(1)}`)
    .join(' ');

  const lastX = w - padR;
  const lastY = toY(vals[vals.length - 1]);
  const midY = toY(50);

  let color = PALETTE.yes;
  if (status === MARKET_STATES.PENDING) color = PALETTE.warn;
  else if (status === MARKET_STATES.CANCELLED) color = PALETTE.neutral;
  else if (status === MARKET_STATES.RESOLVED) {
    color = resolvedOutcome === 'AGAINST' || resolvedOutcome === 'no' ? PALETTE.no : PALETTE.yes;
  }

  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="block w-full h-[46px]">
      <line
        x1="0"
        y1={midY.toFixed(1)}
        x2={w}
        y2={midY.toFixed(1)}
        stroke={PALETTE.border}
        strokeWidth="1"
        strokeDasharray="2 2"
        vectorEffect="non-scaling-stroke"
      />
      <polyline
        points={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={lastX} cy={lastY.toFixed(1)} r="3" fill={color} />
    </svg>
  );
}
