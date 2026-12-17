import React from 'react';
import { MARKET_STATES } from '../../../config/constants';
import { SelectDropdown } from '../../common/SelectDropdown';

const STATUS_FILTERS = [
  ['ALL', 'Tutti'],
  [MARKET_STATES.OPEN, 'Aperti'],
  [MARKET_STATES.PENDING, 'In attesa'],
  [MARKET_STATES.RESOLVED, 'Risolti'],
  [MARKET_STATES.CANCELLED, 'Annullati'],
];

const SORT_OPTIONS = [
  ['liquidity', 'Più liquidi'],
  ['probability', 'Più probabili'],
  ['closing', 'In scadenza'],
];

export function MarketsToolbar({
  activeStatus,
  onSelectStatus,
  sortBy,
  onChangeSort,
  onlyStaked = false,
  onToggleStaked,
  stakedCount = 0,
}) {
  return (
    <div className="flex items-center justify-between gap-3 flex-wrap mb-5">
      <div className="flex items-center gap-1.5 flex-wrap">
        {STATUS_FILTERS.map(([status, label]) => (
          <button
            key={status}
            type="button"
            onClick={() => onSelectStatus(status)}
            className={`h-9 px-3.5 border border-b-2 rounded-control text-[13.5px] font-semibold whitespace-nowrap transition-all ${
              activeStatus === status
                ? 'bg-primary border-primary text-surface'
                : 'bg-surface border-line text-ink-2 hover:border-line-strong hover:text-ink hover:bg-surface-subtle'
            }`}
          >
            {label}
          </button>
        ))}

        <button
          type="button"
          onClick={onToggleStaked}
          aria-pressed={onlyStaked}
          className={`h-9 px-3.5 border border-b-2 rounded-control text-[13.5px] font-semibold whitespace-nowrap transition-all inline-flex items-center gap-1.5 ${
            onlyStaked
              ? 'bg-primary border-primary text-surface'
              : 'bg-surface border-line text-ink-2 hover:border-line-strong hover:text-ink hover:bg-surface-subtle'
          }`}
        >
          Le mie puntate
          <span
            className={`font-mono text-[11.5px] font-bold px-1.5 py-0.5 rounded-pill ${
              onlyStaked ? 'bg-surface/20 text-surface' : 'bg-surface-subtle text-ink-3'
            }`}
          >
            {stakedCount}
          </span>
        </button>
      </div>

      <SelectDropdown
        value={sortBy}
        onChange={onChangeSort}
        options={SORT_OPTIONS}
        ariaLabel="Ordina mercati"
        triggerClassName="h-9 min-w-[156px] px-3.5 border border-line border-b-2 rounded-control bg-surface text-[13.5px] font-semibold text-ink cursor-pointer transition-all duration-200 hover:border-line-strong hover:bg-surface-subtle focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
        menuClassName="min-w-[172px]"
      />
    </div>
  );
}
