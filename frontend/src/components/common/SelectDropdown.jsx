import React, { useEffect, useRef, useState } from 'react';
import { ChevronDownIcon, CheckIcon } from './Icons';

export function SelectDropdown({
  value,
  onChange,
  options,
  ariaLabel,
  triggerClassName = '',
  menuClassName = '',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  const normalized = options.map((opt) =>
    Array.isArray(opt)
      ? { value: opt[0], label: opt[1] }
      : typeof opt === 'object' && opt !== null
      ? opt
      : { value: opt, label: String(opt) }
  );

  const selected = normalized.find((o) => o.value === value) || normalized[0];

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        onClick={() => setIsOpen((v) => !v)}
        className={`flex items-center justify-between gap-2 text-left transition-colors ${triggerClassName}`}
      >
        <span className="truncate">{selected?.label}</span>
        <ChevronDownIcon
          className={`w-4 h-4 flex-none text-ink-2 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className={`absolute left-0 right-0 mt-1.5 z-50 bg-surface border border-line-strong border-b-2 rounded-card shadow-lg py-1.5 max-h-60 overflow-y-auto ${menuClassName}`}
        >
          {normalized.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                className={`w-full text-left px-3.5 py-2 text-[13.5px] font-semibold flex items-center justify-between gap-2 transition-colors ${
                  active
                    ? 'bg-primary-soft text-primary font-bold'
                    : 'text-ink-2 hover:bg-surface-subtle hover:text-ink'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {active && <CheckIcon className="w-3.5 h-3.5 text-brand-500 flex-none" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}