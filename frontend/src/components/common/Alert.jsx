import React from 'react';
import { AlertTriangleIcon, CheckCircleIcon } from './Icons';

export function Alert({ variant = 'info', title, children, className = '' }) {
  const variantStyles = {
    info: {
      container: 'bg-brand-50 border-brand-100 border-l-[3px] border-l-brand-500 text-ink-2',
      icon: 'text-brand-500',
    },
    success: {
      container: 'bg-favor-light border-favor-border border-l-[3px] border-l-favor text-ink-2',
      icon: 'text-favor',
    },
    warning: {
      container: 'bg-warn-light border-warn-border border-l-[3px] border-l-warn text-ink-2',
      icon: 'text-warn',
    },
    error: {
      container: 'bg-against-light border-against-border border-l-[3px] border-l-against text-ink-2',
      icon: 'text-against',
    },
  }[variant] || {
    container: 'bg-surface-subtle border-line text-ink-2',
    icon: 'text-ink-3',
  };

  const IconComponent = variant === 'success' ? CheckCircleIcon : AlertTriangleIcon;

  return (
    <div className={`px-3.5 py-3 rounded-control border flex gap-2.5 text-[13px] leading-relaxed ${variantStyles.container} ${className}`}>
      <IconComponent className={`w-4 h-4 flex-shrink-0 mt-0.5 ${variantStyles.icon}`} />
      <div className="flex-1">
        {title && <h4 className="font-bold mb-0.5 text-ink">{title}</h4>}
        <div>{children}</div>
      </div>
    </div>
  );
}
