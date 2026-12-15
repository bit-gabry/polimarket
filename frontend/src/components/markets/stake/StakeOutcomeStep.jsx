import React from 'react';
import { Button } from '../../common/Button';
import { ArrowRightIcon, CheckCircleIcon } from '../../common/Icons';

export function StakeOutcomeStep({
  side,
  onSelectSide,
  pctYes,
  multYes,
  multNo,
  winPool,
  disabled,
  onNext,
}) {
  return (
    <div>
      <div className="text-[13px] font-semibold text-ink-2 mb-2.5">
        Seleziona l&apos;esito previsto
      </div>
      <div className="grid grid-cols-2 gap-2.5 mb-4">
        <button
          type="button"
          onClick={() => onSelectSide('yes')}
          className={`flex flex-col gap-1.5 p-3.5 border border-b-2 rounded-control text-left transition-all ${
            side === 'yes'
              ? 'border-favor bg-favor-light'
              : 'border-line bg-surface hover:border-line-strong hover:bg-canvas'
          }`}
        >
          <div className="flex items-center justify-between font-bold text-[14.5px] text-favor">
            <span>Sì</span>
            <CheckCircleIcon className="w-4 h-4" />
          </div>
          <div className="font-display text-2xl font-bold tracking-tight text-ink leading-none">
            {pctYes}%
          </div>
          <div className="font-mono text-xs font-semibold text-ink-2">Quota {multYes}</div>
        </button>

        <button
          type="button"
          onClick={() => onSelectSide('no')}
          className={`flex flex-col gap-1.5 p-3.5 border border-b-2 rounded-control text-left transition-all ${
            side === 'no'
              ? 'border-against bg-against-light'
              : 'border-line bg-surface hover:border-line-strong hover:bg-canvas'
          }`}
        >
          <div className="flex items-center justify-between font-bold text-[14.5px] text-against">
            <span>No</span>
            <CheckCircleIcon className="w-4 h-4" />
          </div>
          <div className="font-display text-2xl font-bold tracking-tight text-ink leading-none">
            {100 - pctYes}%
          </div>
          <div className="font-mono text-xs font-semibold text-ink-2">Quota {multNo}</div>
        </button>
      </div>

      <div className="border-t border-line pt-2.5 space-y-1 text-[13.5px] text-ink-2 mb-4">
        <div className="flex justify-between">
          <span>Pool scelto ({side === 'yes' ? 'Sì' : 'No'})</span>
          <b className="font-mono text-ink">{winPool.toFixed(2)} ETH</b>
        </div>
        <div className="flex justify-between">
          <span>Moltiplicatore implicito</span>
          <b className="font-mono text-ink">{side === 'yes' ? multYes : multNo}</b>
        </div>
      </div>

      <Button
        variant="accent"
        className="w-full"
        icon={ArrowRightIcon}
        disabled={disabled}
        onClick={onNext}
      >
        Continua
      </Button>
    </div>
  );
}
