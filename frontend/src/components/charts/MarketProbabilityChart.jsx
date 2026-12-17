import React, { useState, useRef } from 'react';
import { PALETTE } from '../../config/categories';

export function MarketProbabilityChart({ history = [], currentPctYes = 50 }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const [tipLeft, setTipLeft] = useState(14);
  const svgRef = useRef(null);

  const series = history.length > 1
    ? history
    : [
        { t: Date.now() - 3600000, v: currentPctYes },
        { t: Date.now(), v: currentPctYes },
      ];

  const W = 680;
  const H = 296;
  const padL = 18;
  const padR = 48;
  const padT = 18;
  const padB = 26;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const vals = series.map((p) => Number(p.v ?? p.probability ?? currentPctYes));
  const noVals = vals.map((v) => Number((100 - v).toFixed(1)));
  let min = Math.min(...vals, ...noVals);
  let max = Math.max(...vals, ...noVals);
  min = Math.max(0, Math.floor((min - 4) / 5) * 5);
  max = Math.min(100, Math.ceil((max + 4) / 5) * 5);
  const range = max - min || 1;

  const X = (i) => padL + (i / (series.length - 1)) * innerW;
  const Y = (v) => padT + innerH - ((v - min) / range) * innerH;

  const linePts = vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const linePtsNo = noVals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');

  const gridTicks = Array.from({ length: 5 }, (_, i) => min + (range / 4) * i);
  const lastIdx = vals.length - 1;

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
    const leftPos = mousePx > rect.width - 154 ? mousePx - 142 : mousePx + 12;
    setTipLeft(Math.max(12, leftPos));
  };

  const hoverPoint = hoverIdx !== null ? series[hoverIdx] : null;
  const hoverDate = hoverPoint?.t ? new Date(hoverPoint.t) : null;

  return (
    <div className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="block w-full h-auto cursor-crosshair"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {gridTicks.map((v) => {
          const y = Y(v);
          return (
            <g key={v}>
              <line
                x1={padL}
                y1={y.toFixed(1)}
                x2={padL + innerW}
                y2={y.toFixed(1)}
                stroke={PALETTE.gridLine}
                strokeWidth="1"
              />
              <text
                x={padL + innerW + 8}
                y={(y + 4).toFixed(1)}
                fontSize="11.5"
                fill={PALETTE.neutral}
                className="font-mono"
              >
                {v.toFixed(0)}%
              </text>
            </g>
          );
        })}

        <polyline
          points={linePtsNo}
          fill="none"
          stroke={PALETTE.no}
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <polyline
          points={linePts}
          fill="none"
          stroke={PALETTE.yes}
          strokeWidth="2.3"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        <circle cx={X(lastIdx)} cy={Y(noVals[lastIdx])} r="3.8" fill={PALETTE.no} />
        <circle cx={X(lastIdx)} cy={Y(vals[lastIdx])} r="4.3" fill={PALETTE.yes} />

        {hoverIdx !== null && (
          <g>
            <line
              x1={X(hoverIdx)}
              y1={padT}
              x2={X(hoverIdx)}
              y2={padT + innerH}
              stroke="#BDB7A6"
              strokeWidth="1.3"
              strokeDasharray="3 3"
            />
            <circle cx={X(hoverIdx)} cy={Y(vals[hoverIdx])} r="4.8" fill={PALETTE.yes} stroke={PALETTE.surface} strokeWidth="2" />
            <circle cx={X(hoverIdx)} cy={Y(noVals[hoverIdx])} r="4.8" fill={PALETTE.no} stroke={PALETTE.surface} strokeWidth="2" />
          </g>
        )}
      </svg>

      {hoverIdx !== null && (
        <div
          className="absolute top-2.5 px-3 py-2 border border-line-strong border-b-2 rounded-control bg-surface text-[12.5px] pointer-events-none whitespace-nowrap z-[5]"
          style={{ left: `${tipLeft}px` }}
        >
          {hoverDate && !isNaN(hoverDate.getTime()) && (
            <div className="text-ink-3 text-[11.5px] font-semibold mb-1">
              {hoverDate.toLocaleString('en-US', { day: '2-digit', month: 'short' })},{' '}
              {hoverDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
            </div>
          )}
          <div className="flex justify-between gap-4 font-semibold text-favor">
            <span>Yes</span>
            <span className="font-mono font-bold">{vals[hoverIdx].toFixed(1)}%</span>
          </div>
          <div className="flex justify-between gap-4 font-semibold text-against">
            <span>No</span>
            <span className="font-mono font-bold">{noVals[hoverIdx].toFixed(1)}%</span>
          </div>
        </div>
      )}
    </div>
  );
}
