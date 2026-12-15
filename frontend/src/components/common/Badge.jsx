import React from 'react';

export function Badge({ children, variant = 'neutral', size = 'sm', className = '' }) {
  const variantClasses = {
    open: 'bg-favor-light text-favor border border-favor-border',
    pending: 'bg-warn-light text-warn border border-warn-border',
    resolved: 'bg-favor-light text-favor border border-favor-border',
    'resolved-no': 'bg-against-light text-against border border-against-border',
    cancelled: 'bg-surface-subtle text-ink-2 border border-line',
    draft: 'bg-surface-subtle text-ink-2 border border-line',
    representative: 'bg-primary-soft text-primary border border-primary-border',
    oracle: 'bg-brand-50 text-brand-500 border border-brand-100',
    oracle_admin: 'bg-brand-50 text-brand-500 border border-brand-100',
    student: 'bg-surface-subtle text-ink-2 border border-line',
    accent: 'bg-brand-50 text-brand-500 border border-brand-100',
    cat: 'bg-surface-subtle text-ink-2',
    neutral: 'bg-surface-subtle text-ink-2 border border-line',
    success: 'bg-favor-light text-favor border border-favor-border',
    danger: 'bg-against-light text-against border border-against-border',
  }[variant] || 'bg-surface-subtle text-ink-2 border border-line';

  const sizeClasses = {
    xs: 'text-[10.5px] px-2 py-0.5',
    sm: 'text-[11.5px] px-2.5 py-0.5',
    md: 'text-xs px-3 py-1',
  }[size] || 'text-[11.5px] px-2.5 py-0.5';

  return (
    <span className={`inline-flex items-center gap-1.5 font-bold rounded-pill whitespace-nowrap leading-[1.45] ${variantClasses} ${sizeClasses} ${className}`}>
      {children}
    </span>
  );
}
