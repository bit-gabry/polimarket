import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSocket } from '../../contexts/SocketContext';
import { marketService } from '../../services/marketService';
import { formatEthAddress, formatWeiToEth } from '../../utils/formatters';

const MAX_TRADES = 20;

export function LiveTicker() {
  const { socket, isConnected } = useSocket();
  const [trades, setTrades] = useState([]);

  // Last stakes of the whole platform: loaded from the API and reloaded at every
  // stake broadcast to all clients (activity:stake), not only those of the
  // market rooms this client has joined.
  useEffect(() => {
    let active = true;
    const loadTrades = () =>
      marketService
        .getRecentActivity(MAX_TRADES)
        .then((data) => {
          if (active) setTrades(data?.stakes ?? []);
        })
        .catch(() => {});

    loadTrades();
    socket?.on('activity:stake', loadTrades);
    return () => {
      active = false;
      socket?.off('activity:stake', loadTrades);
    };
  }, [socket]);

  const renderGroup = (isDuplicate = false) => (
    <div className="flex items-center" aria-hidden={isDuplicate || undefined}>
      {trades.map((t, idx) => {
        const isYes = t.outcome === 'IN_FAVOR' || t.side === 'yes' || t.position === 0;
        const amt = t.amountEth ?? formatWeiToEth(t.amount || '0', 2);
        const actor = t.userEmail
          ? t.userEmail.split('@')[0]
          : formatEthAddress(t.userAddress || t.who || '');

        return (
          <Link
            key={`${t.txHash || idx}-${isDuplicate ? 'dup' : 'orig'}`}
            to={`/markets/${t.marketId}`}
            className="inline-flex items-center gap-2 px-5 h-10 border-r border-white/10 text-surface-subtle hover:bg-white/10 hover:text-surface transition-colors whitespace-nowrap"
          >
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-pill font-mono text-[10.5px] font-bold tracking-wide text-surface ${
                isYes ? 'bg-favor' : 'bg-against'
              }`}
            >
              {isYes ? 'SÌ' : 'NO'}
            </span>
            <span className="font-mono font-bold text-surface">{amt} ETH</span>
            <span className="font-mono text-line-strong text-[12.5px]">{actor}</span>
            <span className="opacity-45">·</span>
            <span className="max-w-[260px] truncate text-canvas font-medium">{t.marketTitle}</span>
          </Link>
        );
      })}
    </div>
  );

  return (
    <div className="h-10 bg-primary text-canvas flex items-center overflow-hidden border-b border-primary-hover text-[13px] group">
      <div className="inline-flex items-center gap-2 h-full px-4 bg-primary-hover border-r border-white/15 font-mono text-[11.5px] font-bold tracking-widest uppercase text-surface whitespace-nowrap flex-none z-[2]">
        <span
          className={`w-2 h-2 rounded-full ${
            isConnected
              ? 'bg-favor shadow-[0_0_0_2px_rgba(21,128,61,0.35)] animate-[pulseDot_1.8s_ease-in-out_infinite]'
              : 'bg-ink-3'
          }`}
        />
        <span>LIVE</span>
      </div>

      <div className="flex-1 overflow-hidden h-full flex items-center">
        {trades.length > 0 ? (
          <div className="flex w-max animate-[tickerScroll_44s_linear_infinite] group-hover:[animation-play-state:paused]">
            {renderGroup(false)}
            {renderGroup(true)}
          </div>
        ) : (
          <div className="px-5 text-xs text-surface-subtle/80 font-mono truncate">
            Non ci sono mercati attivi
          </div>
        )}
      </div>
    </div>
  );
}
