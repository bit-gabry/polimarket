import React from 'react';
import { Spinner } from './Spinner';

export function Button({
  children,
  type = 'button',
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled = false,
  icon: Icon,
  className = '',
  onClick,
  ...props
}) {
  const baseClasses =
    'inline-flex items-center justify-center font-bold rounded-control transition-all duration-150 focus-visible:outline-2 focus-visible:outline-brand-500 focus-visible:outline-offset-2 disabled:bg-surface-subtle disabled:border-line disabled:text-ink-3 disabled:cursor-default disabled:transform-none select-none cursor-pointer active:scale-[0.98]';

  const variantClasses = {
    primary: 'bg-primary hover:bg-primary-hover text-surface border border-primary border-b-2 border-b-primary-hover',
    accent: 'bg-brand-500 hover:bg-brand-700 text-surface border border-brand-500 border-b-2 border-b-brand-700',
    secondary: 'bg-surface hover:bg-surface-subtle text-ink-2 border border-line border-b-2 hover:border-line-strong',
    favor: 'bg-favor-light hover:bg-favor text-favor hover:text-surface border border-favor-border hover:border-favor border-b-2',
    against: 'bg-against-light hover:bg-against text-against hover:text-surface border border-against-border hover:border-against border-b-2',
    outline: 'bg-surface hover:bg-surface-subtle text-ink border border-line border-b-2 hover:border-line-strong',
    ghost: 'text-ink-2 hover:text-ink hover:bg-surface-subtle',
    danger: 'bg-against hover:bg-against-dark text-surface border border-against border-b-2 border-b-against-dark',
  }[variant] || '';

  const sizeClasses = {
    sm: 'text-[13px] h-9 px-3.5 gap-1.5',
    md: 'text-sm h-[43px] px-4 gap-2',
    lg: 'text-[15px] h-11 px-5 gap-2',
  }[size] || '';

  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={`${baseClasses} ${variantClasses} ${sizeClasses} ${className}`}
      onClick={onClick}
      {...props}
    >
      {isLoading && <Spinner size="sm" />}
      {!isLoading && Icon && <Icon className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />}
      <span>{children}</span>
    </button>
  );
}
