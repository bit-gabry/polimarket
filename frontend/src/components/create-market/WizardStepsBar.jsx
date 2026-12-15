import React from 'react';
import { CheckIcon } from '../common/Icons';

const WIZARD_STEPS = [
  [1, 'Fase 1', 'Proposta'],
  [2, 'Fase 2', 'Metrica & Soglia'],
  [3, 'Fase 3', 'Calendario'],
  [4, 'Fase 4', 'Revisione & Firma'],
];

export function WizardStepsBar({ step, onSelectStep }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mb-5">
      {WIZARD_STEPS.map(([n, kicker, label]) => {
        const active = step === n;
        const done = step > n;
        return (
          <button
            key={n}
            type="button"
            onClick={() => onSelectStep(n)}
            className={`flex items-center gap-3 p-3.5 border border-b-2 rounded-control text-left transition-colors ${
              active
                ? 'border-brand-500 bg-brand-50'
                : done
                ? 'border-favor-border bg-surface'
                : 'border-line bg-surface'
            }`}
          >
            <span
              className={`w-[26px] h-[26px] rounded-full font-mono text-xs font-bold flex items-center justify-center flex-none ${
                active
                  ? 'bg-brand-500 text-surface'
                  : done
                  ? 'bg-favor text-surface'
                  : 'bg-surface-subtle text-ink-2'
              }`}
            >
              {done ? <CheckIcon className="w-3.5 h-3.5" /> : n}
            </span>
            <div className="min-w-0">
              <div
                className={`font-mono text-[10.5px] font-bold uppercase tracking-wide ${
                  active ? 'text-brand-500' : 'text-ink-3'
                }`}
              >
                {kicker}
              </div>
              <div className="text-[13.5px] font-bold text-ink truncate">{label}</div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
