import React from 'react';
import { Card } from '../common/Card';
import { RepresentativeRow } from './RepresentativeRow';

export function RepresentativesSection({
  title,
  items,
  renderAction,
  emptyTitle,
  emptyDescription,
  className = 'mb-7',
}) {
  return (
    <>
      <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-ink-3 mb-3">
        {title} ({items.length})
      </div>
      {items.length > 0 ? (
        <Card className={`divide-y divide-line ${className}`}>
          {items.map((rep) => (
            <RepresentativeRow key={rep.id} representative={rep} action={renderAction(rep)} />
          ))}
        </Card>
      ) : (
        <div className={`py-10 px-5 text-center text-ink-3 bg-surface border border-line border-b-2 rounded-card ${className}`}>
          <b className="block font-display text-[17px] text-primary mb-1">{emptyTitle}</b>
          {emptyDescription && <span>{emptyDescription}</span>}
        </div>
      )}
    </>
  );
}
