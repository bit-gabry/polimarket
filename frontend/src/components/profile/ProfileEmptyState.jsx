import React from 'react';

export function ProfileEmptyState({ icon: Icon, title, description }) {
  return (
    <div className="py-12 px-5 text-center">
      <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface-subtle text-ink-3 border border-line">
        <Icon className="w-5 h-5" />
      </span>
      <b className="block font-display text-[17px] text-primary mb-1">{title}</b>
      <p className="text-[13.5px] text-ink-3">{description}</p>
    </div>
  );
}
