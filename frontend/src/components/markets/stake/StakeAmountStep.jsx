import React from 'react';
import { Button } from '../../common/Button';
import { ArrowLeftIcon, ArrowRightIcon } from '../../common/Icons';

const PRESET_AMOUNTS = ['0.05', '0.10', '0.50', '1.00'];

export function StakeAmountStep({
  side,
  amount,
  onChangeAmount,
  multYes,
  multNo,
  estPayout,
  netProfit,
  numAmt,
  onBack,
  onNext,
}) {
  return (
    <div>
      <div className="flex justify-between items-center text-[13px] font-semibold text-ink-2 mb-2">
        <span>
          Importo puntata (
          <b className={side === 'yes' ? 'text-favor' : 'text-against'}>
            {side === 'yes' ? 'Sì' : 'No'}
          </b>
          )
        </span>
      </div>

      <div className="flex items-center border border-line border-b-2 rounded-control h-11 px-3 gap-2 bg-canvas focus-within:border-brand-500 focus-within:bg-surface">
        <input
          value={amount}
          onChange={(e) => onChangeAmount(e.target.value)}
          inputMode="decimal"
          className="flex-1 bg-transparent font-mono font-bold text-base min-w-0 text-ink focus:outline-none"
        />
        <span className="font-mono text-ink-3 font-bold text-[13px]">ETH</span>
      </div>

      <div className="grid grid-cols-4 gap-2 my-3">
        {PRESET_AMOUNTS.map((val) => (
          <button
            key={val}
            type="button"
            onClick={() => onChangeAmount(val)}
            className="h-[34px] border border-line border-b-2 rounded-control font-mono text-xs font-semibold text-ink-2 bg-surface hover:border-brand-500 hover:bg-brand-50 hover:text-brand-500 transition-colors"
          >
            {val}
          </button>
        ))}
      </div>

      <div className="border-t border-line pt-2.5 space-y-1 text-[13.5px] text-ink-2 mb-4">
        <div className="flex justify-between">
          <span>Moltiplicatore attuale</span>
          <b className="font-mono text-ink">{side === 'yes' ? multYes : multNo}</b>
        </div>
        <div className="flex justify-between">
          <span>Vincita stimata</span>
          <b className="font-mono text-favor">
            {estPayout > 0 ? `${estPayout.toFixed(3)} ETH` : '—'}
          </b>
        </div>
        <div className="flex justify-between">
          <span>Profitto netto stimato</span>
          <b className="font-mono text-ink">
            {netProfit > 0 ? `+${netProfit.toFixed(3)} ETH` : '—'}
          </b>
        </div>
      </div>

      <div className="grid grid-cols-[auto_1fr] gap-2.5">
        <Button variant="secondary" icon={ArrowLeftIcon} onClick={onBack}>
          Indietro
        </Button>
        <Button
          variant="accent"
          icon={ArrowRightIcon}
          disabled={numAmt <= 0}
          onClick={onNext}
        >
          Rivedi puntata
        </Button>
      </div>
    </div>
  );
}
