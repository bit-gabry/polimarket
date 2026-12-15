import React from 'react';

export function Spinner({ size = 'md', className = '' }) {
  const sizeClasses = {
    sm: 'w-4 h-4 border-2',
    md: 'w-6 h-6 border-2',
    lg: 'w-8 h-8 border-[3px]',
    xl: 'w-10 h-10 border-[3px]',
  }[size] || 'w-6 h-6 border-2';

  return (
    <div
      className={`inline-block animate-spin rounded-full border-solid border-current border-r-transparent align-[-0.125em] ${sizeClasses} ${className}`}
      role="status"
    >
      <span className="sr-only">Caricamento...</span>
    </div>
  );
}
