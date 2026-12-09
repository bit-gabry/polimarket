import React from 'react';
import { useSocket } from '../../contexts/SocketContext';

export function Footer() {
  const { isConnected: isSocketConnected } = useSocket();

  return (
    <footer className="mt-auto border-t border-line bg-surface py-6 text-xs text-ink-3">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-7 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-display font-bold text-primary">PoliMarket</span>
          <span>•</span>
          <span>Politecnico di Bari · Governance Partecipativa</span>
          <span>•</span>
          <span className="font-mono">SAPD 2026/2027</span>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                isSocketConnected ? 'bg-favor' : 'bg-line-strong'
              }`}
            />
            <span>{isSocketConnected ? 'Sync Real-Time Attivo' : 'Sync in connessione'}</span>
          </div>
          <span>•</span>
          <span className="font-mono">Hardhat Localhost</span>
        </div>
      </div>
    </footer>
  );
}
