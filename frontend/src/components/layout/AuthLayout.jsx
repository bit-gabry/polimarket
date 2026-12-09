import React from 'react';
import { Link, Outlet } from 'react-router-dom';

export function AuthLayout() {
  return (
    <div className="min-h-screen flex flex-col justify-between px-5 py-9 bg-canvas text-ink">
      <div className="flex flex-col items-center gap-2">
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
        <span className="font-mono text-[11.5px] font-bold tracking-wider uppercase text-ink-3 text-center">
          Prediction Market Sperimentale · Politecnico di Bari
        </span>
      </div>

      <main className="flex justify-center items-center my-6">
        <div className="w-full max-w-[468px] bg-surface border border-line border-b-[3px] border-b-primary rounded-modal p-[30px] animate-[cardEnter_0.3s_var(--ease-out)]">
          <Outlet />
        </div>
      </main>

      <footer className="text-center text-[12.5px] text-ink-3">
        Governance partecipativa e verifica policy · Politecnico di Bari · Rete Hardhat
      </footer>
    </div>
  );
}
