import React from 'react';
import { CheckIcon } from './Icons';

/**
 * Shared segmented step bar used by every multi-step flow in the app.
 * steps: array of [n, kicker, label] (kicker can be null).
 */
export function StepBar({
  steps,
  step,
  onSelectStep,
  isDone = (n) => step > n,
  compact = false,
  flush = false,
  colsClassName = 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
  className = '',
}) {
  const Wrapper = onSelectStep ? 'button' : 'div';

  return (
    <div
      className={`grid ${colsClassName} gap-px bg-line overflow-hidden ${
        flush
          ? 'border-b border-b-2 border-line'
          : `border border-line border-b-2 ${compact ? 'rounded-control' : 'rounded-card'}`
      } ${className}`}
    >
      {steps.map(([n, kicker, label]) => {
        const active = step === n;
        const done = !active && isDone(n);
        return (
          <Wrapper
            key={n}
            {...(onSelectStep
              ? {
                  type: 'button',
                  onClick: () => onSelectStep(n),
                  'aria-current': active ? 'step' : undefined,
                }
              : {})}
            className={`relative flex items-center ${compact ? 'gap-2 p-2.5' : 'gap-3 p-4'} text-left transition-colors ${
              active ? 'bg-brand-50' : onSelectStep ? 'bg-surface hover:bg-canvas' : 'bg-surface'
            }`}
          >
            {active && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-brand-500" aria-hidden="true" />
            )}
            <span
              className={`${
                compact ? 'w-6 h-6 text-[10.5px]' : 'w-7 h-7 text-xs'
              } rounded-full font-mono font-bold flex items-center justify-center flex-none border ${
                active
                  ? 'bg-brand-500 border-brand-500 text-surface'
                  : done
                  ? 'bg-favor border-favor text-surface'
                  : 'bg-surface-subtle border-line text-ink-2'
              }`}
            >
              {done ? (
                <CheckIcon className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
              ) : (
                n
              )}
            </span>
            <div className="min-w-0">
              {kicker && (
                <div
                  className={`font-mono font-bold uppercase tracking-wide ${
                    compact ? 'text-[9.5px]' : 'text-[10.5px]'
                  } ${active ? 'text-brand-500' : done ? 'text-favor' : 'text-ink-3'}`}
                >
                  {kicker}
                </div>
              )}
              <div
                className={`${
                  compact ? 'text-[12px]' : 'text-[13.5px]'
                } font-bold text-ink truncate`}
              >
                {label}
              </div>
            </div>
          </Wrapper>
        );
      })}
    </div>
  );
}
