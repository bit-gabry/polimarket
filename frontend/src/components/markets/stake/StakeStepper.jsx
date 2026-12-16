import React from 'react';
import { CheckIcon } from '../../common/Icons';

const STEPS = [
  [1, 'Scegli esito'],
  [2, 'Importo'],
  [3, 'Conferma'],
];

export function StakeStepper({ step, confirmedTx }) {
  return (
    <div className="grid grid-cols-3 border-b border-line bg-surface-subtle">
      {STEPS.map(([n, label]) => {
        const active = step === n;
        const done = step > n || (n === 3 && !!confirmedTx);
        return (
          <div
            key={n}
            className={`flex items-center justify-center gap-1.5 py-3 px-1.5 text-xs font-semibold border-b-2 -mb-px transition-colors ${
              active
                ? 'text-brand-500 bg-surface border-brand-500'
                : done
                ? 'text-favor border-transparent'
                : 'text-ink-3 border-transparent'
            }`}
          >
            <span
              className={`w-[19px] h-[19px] rounded-full font-mono text-[10.5px] font-bold inline-flex items-center justify-center border ${
                active
                  ? 'bg-brand-500 border-brand-500 text-surface'
                  : done
                  ? 'bg-favor border-favor text-surface'
                  : 'bg-canvas border-line text-ink-3'
              }`}
            >
              {done ? <CheckIcon className="w-2.5 h-2.5" /> : n}
            </span>
            <span>{label}</span>
          </div>
        );
      })}
    </div>
  );
}
