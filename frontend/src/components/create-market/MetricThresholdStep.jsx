import React from 'react';
import { Button } from '../common/Button';
import { ArrowLeftIcon, ArrowRightIcon } from '../common/Icons';

export function MetricThresholdStep({
  metric,
  onChangeMetric,
  thresholdPct,
  onChangeThresholdPct,
  distribution,
  onBack,
  onNext,
}) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-[19px] font-bold text-primary">
          2. Metrica e soglia oggettiva
        </h2>
        <p className="text-[13.5px] text-ink-2 mt-1">
          Stabilisci il parametro misurabile che determinerà l&apos;esito Sì o No.
        </p>
      </div>

      <div>
        <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Indicatore misurato</label>
        <input
          type="text"
          value={metric}
          onChange={(e) => onChangeMetric(e.target.value)}
          placeholder="es. Occupazione media aule studio DEI"
          className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Soglia obiettivo (%)</label>
          <input
            type="number"
            min="1"
            max="100"
            value={thresholdPct}
            onChange={(e) => onChangeThresholdPct(e.target.value)}
            className="w-full h-[43px] px-3.5 text-[14.5px] font-mono bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
          />
        </div>
        <div>
          <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Modalità distribuzione</label>
          <div className="w-full h-[43px] px-3 flex items-center text-[14.5px] bg-surface-subtle border border-line border-b-2 rounded-control text-ink-2">
            {distribution}
          </div>
        </div>
      </div>

      <p className="text-xs text-ink-3">
        Il comitato Oracle PoliBa confronterà la misurazione finale con questa soglia.
      </p>

      <div className="flex items-center justify-between pt-4 border-t border-line">
        <Button variant="secondary" icon={ArrowLeftIcon} onClick={onBack}>
          Indietro
        </Button>
        <Button variant="accent" icon={ArrowRightIcon} onClick={onNext}>
          Continua
        </Button>
      </div>
    </div>
  );
}
