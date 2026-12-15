import React, { useEffect } from 'react';

export function Modal({ isOpen, onClose, title, subtitle, children, size = 'md', dismissible = true }) {
  useEffect(() => {
    if (!dismissible) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, dismissible]);

  if (!isOpen) return null;

  const widthClass = {
    sm: 'max-w-[424px]',
    md: 'max-w-[472px]',
    lg: 'max-w-[576px]',
  }[size] || 'max-w-[472px]';

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-5 bg-primary/55"
      onMouseDown={(e) => dismissible && e.target === e.currentTarget && onClose?.()}
    >
      <div
        className={`relative w-full ${widthClass} max-h-[88vh] overflow-auto bg-surface border border-line-strong border-b-[3px] border-b-primary rounded-modal p-[26px]`}
        onClick={(e) => e.stopPropagation()}
      >
        {dismissible && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi"
            className="absolute top-[18px] right-[18px] w-8 h-8 flex items-center justify-center rounded-control border border-line border-b-2 bg-canvas text-ink-2 hover:bg-surface-subtle hover:border-line-strong hover:text-ink transition-colors"
          >
            ✕
          </button>
        )}

        {title && (
          <div className={dismissible ? 'pr-9' : ''}>
            <h2 className="font-display text-xl font-bold tracking-tight text-primary">{title}</h2>
            {subtitle && <p className="text-[13.5px] text-ink-2 mt-1">{subtitle}</p>}
          </div>
        )}
        <div className={title ? 'mt-[18px]' : ''}>{children}</div>
      </div>
    </div>
  );
}
