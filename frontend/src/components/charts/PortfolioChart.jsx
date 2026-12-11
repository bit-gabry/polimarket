import React, { useState, useRef } from 'react';
import { PALETTE } from '../../config/categories';

export function PortfolioChart({ history = [], currentTotal = 0 }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const [tipLeft, setTipLeft] = useState(6);
  const svgRef = useRef(null);

  const series = history.length > 1 ? history : [currentTotal, currentTotal];
  const hasHistory = history.length > 1;
  const W = 820;
  const H = 120;
  const padL = 6;
  const padR = 6;
  const padT = 10;
  const padB = 10;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const min = Math.min(...series) * 0.985;
  const max = Math.max(...series) * 1.015;
  const range = max - min || 1;

  const X = (i) => padL + (i / (series.length - 1)) * innerW;
  const Y = (v) => padT + innerH - ((v - min) / range) * innerH;
  const linePts = series.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const lastIdx = series.length - 1;

  const handleMouseMove = (ev) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scaleX = W / rect.width;
    const rawX = (ev.clientX - rect.left) * scaleX;
    const px = Math.min(Math.max(rawX, padL), padL + innerW);
    const i = Math.round(((px - padL) / innerW) * lastIdx);
    setHoverIdx(i);

    const mousePx = ev.clientX - rect.left;
    const leftPos = mousePx > rect.width - 135 ? mousePx - 125 : mousePx + 10;
    setTipLeft(Math.max(6, leftPos));
  };

  if (!hasHistory) {
    return (
      <div className="h-[60px] flex items-center text-xs text-ink-3">
        Storico non ancora disponibile: il valore mostrato è il saldo attuale del wallet.
      </div>
    );
  }

  return (
    <div className="relative h-[120px]">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="block w-full h-full cursor-crosshair"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <line
          x1={padL}
          y1={(padT + innerH * 0.5).toFixed(1)}
          x2={padL + innerW}
          y2={(padT + innerH * 0.5).toFixed(1)}
          stroke={PALETTE.gridLine}
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <polyline
          points={linePts}
          fill="none"
          stroke={PALETTE.yes}
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <circle
          cx={X(lastIdx)}
          cy={Y(series[lastIdx])}
          r="4.4"
          fill={PALETTE.yes}
          stroke={PALETTE.surface}
          strokeWidth="2"
        />
        {hoverIdx !== null && (
          <g>
            <line
              x1={X(hoverIdx)}
              y1={padT}
              x2={X(hoverIdx)}
              y2={padT + innerH}
              stroke={PALETTE.border}
              strokeWidth="1"
              strokeDasharray="2 2"
            />
            <circle cx={X(hoverIdx)} cy={Y(series[hoverIdx])} r="4.8" fill={PALETTE.yes} stroke={PALETTE.surface} strokeWidth="2" />
          </g>
        )}
      </svg>

      {hoverIdx !== null && (
        <div
          className="absolute top-0 px-2.5 py-1.5 bg-surface border border-line-strong border-b-2 rounded-control text-xs pointer-events-none whitespace-nowrap z-[4]"
          style={{ left: `${tipLeft}px` }}
        >
          <span className="text-ink-3 font-semibold">
            {lastIdx - hoverIdx === 0 ? 'Oggi' : `${lastIdx - hoverIdx}g fa`}
          </span>{' '}
          · <b className="font-mono">{Number(series[hoverIdx]).toFixed(2)} ETH</b>
        </div>
      )}
    </div>
  );
}
