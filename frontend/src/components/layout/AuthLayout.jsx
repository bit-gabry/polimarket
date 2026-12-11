import React from 'react';
import { Link, Outlet } from 'react-router-dom';

export function AuthLayout() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-canvas text-ink">
      {/* Simple animated background: two soft brand orbs and a light grid. */}
      <div className="auth-bg pointer-events-none absolute inset-0" aria-hidden="true">
        <span className="auth-orb auth-orb-brand" />
        <span className="auth-orb auth-orb-favor" />
        <span className="auth-orb auth-orb-accent" />
      </div>

      <div className="relative z-10 flex min-h-screen flex-col items-center justify-center px-5 py-10">
        <Link to="/markets" className="inline-flex items-center gap-2.5 text-primary group">
          <svg
            className="w-[30px] h-[30px] transition-transform duration-200 group-hover:scale-105"
            viewBox="0 0 28 28"
            aria-hidden="true"
          >
            <rect width="28" height="28" rx="7" fill="#132544" />
            <rect x="6.5" y="13.5" width="5.5" height="8" rx="2" fill="#1D5BD6" />
            <rect x="15.5" y="6.5" width="6" height="15" rx="2.2" fill="#15803D" />
          </svg>
          <span className="font-display text-[21px] font-bold tracking-tight text-primary leading-none">
            PoliMarket
          </span>
          <span className="font-mono text-[11px] font-bold tracking-wider px-2.5 py-0.5 rounded-pill bg-brand-50 text-brand-500 border border-brand-100">
            POLIBA
          </span>
        </Link>

        <main className="mt-8 flex w-full justify-center items-center">
          <div className="w-full max-w-[468px] bg-surface/95 backdrop-blur border border-line border-b-[3px] border-b-primary rounded-modal p-[30px] shadow-[0_20px_60px_-30px_rgba(19,37,68,0.35)] animate-[cardEnter_0.3s_var(--ease-out)]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
