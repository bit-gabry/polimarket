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
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-line border border-line border-b-2 rounded-card overflow-hidden mb-5">
      {WIZARD_STEPS.map(([n, kicker, label]) => {
        const active = step === n;
        const done = step > n;
        return (
          <button
            key={n}
            type="button"
            onClick={() => onSelectStep(n)}
            aria-current={active ? 'step' : undefined}
            className={`relative flex items-center gap-3 p-4 text-left transition-colors ${
              active ? 'bg-brand-50' : 'bg-surface hover:bg-canvas'
            }`}
          >
            {active && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-brand-500" aria-hidden="true" />
            )}
            <span
              className={`w-7 h-7 rounded-full font-mono text-xs font-bold flex items-center justify-center flex-none border ${
                active
                  ? 'bg-brand-500 border-brand-500 text-surface'
                  : done
                  ? 'bg-favor border-favor text-surface'
                  : 'bg-surface-subtle border-line text-ink-2'
              }`}
            >
              {done ? <CheckIcon className="w-3.5 h-3.5" /> : n}
            </span>
            <div className="min-w-0">
              <div
                className={`font-mono text-[10.5px] font-bold uppercase tracking-wide ${
                  active ? 'text-brand-500' : done ? 'text-favor' : 'text-ink-3'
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
