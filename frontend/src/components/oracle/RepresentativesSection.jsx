import React from 'react';
import { Card } from '../common/Card';
import { UserIcon } from '../common/Icons';
import { RepresentativeRow } from './RepresentativeRow';

export function RepresentativesSection({
  title,
  items,
  renderAction,
  emptyTitle,
  emptyDescription,
  className = 'mb-7',
  emptyIcon: EmptyIcon = UserIcon,
}) {
  return (
    <>
      <div className="flex items-center gap-2 mb-3">
        <h2 className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-ink-3">
          {title}
        </h2>
        <span className="font-mono text-[11px] font-bold leading-none px-2 py-1 rounded-pill bg-surface-subtle text-ink-2 border border-line">
          {items.length}
        </span>
      </div>
      {items.length > 0 ? (
        <Card className={`divide-y divide-line ${className}`}>
          {items.map((rep) => (
            <RepresentativeRow key={rep.id} representative={rep} action={renderAction(rep)} />
          ))}
        </Card>
      ) : (
        <div className={`py-10 px-5 text-center text-ink-3 bg-surface border border-line border-b-2 rounded-card ${className}`}>
          <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface-subtle text-ink-3 border border-line">
            <EmptyIcon className="w-5 h-5" />
          </span>
          <b className="block font-display text-[17px] text-primary mb-1">{emptyTitle}</b>
          {emptyDescription && <span className="text-[13.5px]">{emptyDescription}</span>}
        </div>
      )}
    </>
  );
}
