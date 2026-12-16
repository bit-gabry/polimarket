import React from 'react';
import { CATEGORIES, CAT_LABEL } from '../../../config/categories';
import {
  LayoutGridIcon,
  BookOpenIcon,
  UtensilsIcon,
  BusIcon,
  BuildingIcon,
  LayersIcon,
  CalendarIcon,
} from '../../common/Icons';

const CAT_ICONS = {
  tutti: LayoutGridIcon,
  studio: BookOpenIcon,
  mensa: UtensilsIcon,
  trasporti: BusIcon,
  residenze: BuildingIcon,
  biblioteca: LayersIcon,
  eventi: CalendarIcon,
};

export function CategorySidebar({ activeCat, onSelectCategory, categoryCounts }) {
  return (
    <aside className="hidden lg:block sticky top-[136px] bg-surface border border-line border-b-2 rounded-card p-3.5">
      <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3 mb-2.5 px-2.5">
        Ambiti Campus Orabona
      </div>
      <div className="flex flex-col gap-1">
        {CATEGORIES.map((c) => {
          const Icon = CAT_ICONS[c] || LayoutGridIcon;
          const count = categoryCounts[c] ?? 0;
          const isActive = activeCat === c;

          return (
            <button
              key={c}
              type="button"
              onClick={() => onSelectCategory(c)}
              className={`flex items-center justify-between w-full px-3 py-2.5 rounded-control text-[14.5px] font-semibold transition-all ${
                isActive
                  ? 'bg-primary text-surface'
                  : 'text-ink-2 hover:bg-surface-subtle hover:text-ink hover:translate-x-0.5'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Icon className={`w-[17px] h-[17px] flex-none ${isActive ? 'text-brand-100' : 'text-ink-3'}`} />
                <span>{CAT_LABEL[c]}</span>
              </span>
              <span
                className={`font-mono text-xs font-semibold px-2 py-0.5 rounded-pill ${
                  isActive ? 'bg-white/15 text-surface' : 'bg-canvas text-ink-2'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

export function CategoryPills({ activeCat, onSelectCategory }) {
  return (
    <div className="flex lg:hidden gap-2 overflow-x-auto pb-2 mb-3.5">
      {CATEGORIES.map((c) => {
        const Icon = CAT_ICONS[c] || LayoutGridIcon;
        return (
          <button
            key={c}
            type="button"
            onClick={() => onSelectCategory(c)}
            className={`inline-flex items-center gap-1.5 h-9 px-3.5 border border-b-2 rounded-control text-[13.5px] font-semibold whitespace-nowrap ${
              activeCat === c
                ? 'bg-primary border-primary text-surface'
                : 'bg-surface border-line text-ink-2 hover:border-line-strong'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{CAT_LABEL[c]}</span>
          </button>
        );
      })}
    </div>
  );
}
