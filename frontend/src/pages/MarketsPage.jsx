import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MarketCard } from '../components/markets/MarketCard';
import { marketService } from '../services/marketService';
import { useSocket } from '../contexts/SocketContext';
import { MARKET_STATES } from '../config/constants';
import { CATEGORIES, CAT_LABEL } from '../config/categories';
import { formatWeiToEth } from '../utils/formatters';
import { Spinner } from '../components/common/Spinner';
import { Alert } from '../components/common/Alert';
import { Badge } from '../components/common/Badge';
import {
  LayoutGridIcon,
  BookOpenIcon,
  UtensilsIcon,
  BusIcon,
  BuildingIcon,
  LayersIcon,
  CalendarIcon,
  ChevronDownIcon,
} from '../components/common/Icons';

const CAT_ICONS = {
  tutti: LayoutGridIcon,
  studio: BookOpenIcon,
  mensa: UtensilsIcon,
  trasporti: BusIcon,
  residenze: BuildingIcon,
  biblioteca: LayersIcon,
  eventi: CalendarIcon,
};

const STATUS_FILTERS = [
  ['ALL', 'Tutti'],
  [MARKET_STATES.OPEN, 'Aperti'],
  [MARKET_STATES.PENDING, 'In attesa'],
  [MARKET_STATES.RESOLVED, 'Risolti'],
  [MARKET_STATES.CANCELLED, 'Annullati'],
];

export function MarketsPage() {
  const [searchParams] = useSearchParams();
  const { socket } = useSocket();
  const searchQuery = (searchParams.get('q') || '').toLowerCase();

  const [markets, setMarkets] = useState([]);
  const [activeCat, setActiveCat] = useState('tutti');
  const [activeStatus, setActiveStatus] = useState('ALL');
  const [sortBy, setSortBy] = useState('liquidity');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    async function fetchMarkets() {
      try {
        setIsLoading(true);
        setError(null);
        const data = await marketService.getMarkets();
        if (mounted) {
          setMarkets(Array.isArray(data) ? data : data?.markets || []);
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || 'Impossibile caricare i mercati dal server.');
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    }
    fetchMarkets();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!socket) return;
    const handleUpdate = (payload) => {
      if (!payload?.marketId) return;
      setMarkets((prev) =>
        prev.map((m) => (m.id === payload.marketId ? { ...m, ...payload } : m))
      );
    };
    socket.on('odds:updated', handleUpdate);
    socket.on('market:stateChanged', handleUpdate);
    return () => {
      socket.off('odds:updated', handleUpdate);
      socket.off('market:stateChanged', handleUpdate);
    };
  }, [socket]);

  const filteredMarkets = useMemo(() => {
    const list = markets.filter((m) => {
      const catMatch = activeCat === 'tutti' || (m.category || '').toLowerCase() === activeCat;
      const statusMatch = activeStatus === 'ALL' || m.current_state === activeStatus;
      const searchMatch =
        !searchQuery ||
        (m.title || '').toLowerCase().includes(searchQuery) ||
        (m.description || '').toLowerCase().includes(searchQuery);
      return catMatch && statusMatch && searchMatch;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'probability') {
        const aFav = Number(a.total_in_favor || 0) / Math.max(1, Number(a.total_pool || 1));
        const bFav = Number(b.total_in_favor || 0) / Math.max(1, Number(b.total_pool || 1));
        return bFav - aFav;
      }
      if (sortBy === 'closing') {
        const aTime = a.current_state === MARKET_STATES.OPEN ? new Date(a.deadline).getTime() : Infinity;
        const bTime = b.current_state === MARKET_STATES.OPEN ? new Date(b.deadline).getTime() : Infinity;
        return aTime - bTime;
      }
      return Number(b.total_pool || 0) - Number(a.total_pool || 0);
    });
  }, [markets, activeCat, activeStatus, searchQuery, sortBy]);

  const totalVolumeWei = useMemo(
    () => markets.reduce((sum, m) => sum + BigInt(m.total_pool || 0), 0n),
    [markets]
  );
  const openCount = useMemo(
    () => markets.filter((m) => m.current_state === MARKET_STATES.OPEN).length,
    [markets]
  );
  const totalParticipants = useMemo(
    () => markets.reduce((sum, m) => sum + (Number(m.participants_count) || 0), 0),
    [markets]
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[228px_minmax(0,1fr)] gap-[30px] items-start">
      <aside className="hidden lg:block sticky top-[136px] bg-surface border border-line border-b-2 rounded-card p-3.5">
        <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3 mb-2.5 px-2.5">
          Ambiti Campus Orabona
        </div>
        <div className="flex flex-col gap-1">
          {CATEGORIES.map((c) => {
            const Icon = CAT_ICONS[c] || LayoutGridIcon;
            const count =
              c === 'tutti'
                ? markets.length
                : markets.filter((m) => (m.category || '').toLowerCase() === c).length;
            const isActive = activeCat === c;

            return (
              <button
                key={c}
                type="button"
                onClick={() => setActiveCat(c)}
                className={`flex items-center justify-between w-full px-3 py-2.5 rounded-control text-[14.5px] font-semibold transition-all ${
                  isActive
                    ? 'bg-primary text-surface'
                    : 'text-ink-2 hover:bg-surface-subtle hover:text-ink hover:translate-x-0.5'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-[17px] h-[17px] flex-none ${isActive ? 'text-brand-100' : 'text-ink-3'}`} />
                  <span>{CAT_LABEL[c]}</span>
                </span>
                <span
                  className={`font-mono text-xs font-semibold px-2 py-0.5 rounded-pill ${
                    isActive ? 'bg-white/15 text-surface' : 'bg-canvas text-ink-2'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      <section>
        <div className="mb-5">
          <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-brand-500 mb-1">
            Osservatorio Policy · Politecnico di Bari
          </div>
          <h1 className="font-display text-[30px] font-bold tracking-tight leading-tight text-primary">
            Mercati di Ateneo
          </h1>
          <p className="text-ink-2 text-[14.5px] mt-1">
            Esiti delle sperimentazioni attive nei dipartimenti DEI, DMMM, DICATECh, ArCoD e nei servizi ADISU
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 bg-surface border border-line border-b-2 rounded-card mb-5 overflow-hidden">
          <div className="px-5 py-3.5 border-b sm:border-b-0 sm:border-r border-line flex flex-col gap-0.5">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
              Volume totale in gioco
            </span>
            <div className="flex items-baseline gap-2.5">
              <span className="font-display text-[23px] font-bold tracking-tight text-primary">
                {formatWeiToEth(totalVolumeWei.toString(), 2)} ETH
              </span>
              <Badge variant="accent" size="xs">Sepolia</Badge>
            </div>
          </div>
          <div className="px-5 py-3.5 border-b sm:border-b-0 sm:border-r border-line flex flex-col gap-0.5">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
              Mercati attivi
            </span>
            <div className="flex items-baseline gap-2.5">
              <span className="font-display text-[23px] font-bold tracking-tight text-primary">
                {openCount}
              </span>
              <span className="text-[13px] text-ink-2 font-medium">
                su {markets.length} proposte PoliBa
              </span>
            </div>
          </div>
          <div className="px-5 py-3.5 flex flex-col gap-0.5">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
              Partecipanti campus
            </span>
            <div className="flex items-baseline gap-2.5">
              <span className="font-display text-[23px] font-bold tracking-tight text-primary">
                {totalParticipants}
              </span>
              <span className="text-[13px] text-ink-2 font-medium">
                studenti, dottorandi e docenti
              </span>
            </div>
          </div>
        </div>

        <div className="flex lg:hidden gap-2 overflow-x-auto pb-2 mb-3.5">
          {CATEGORIES.map((c) => {
            const Icon = CAT_ICONS[c] || LayoutGridIcon;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setActiveCat(c)}
                className={`inline-flex items-center gap-1.5 h-9 px-3.5 border border-b-2 rounded-control text-[13.5px] font-semibold whitespace-nowrap ${
                  activeCat === c
                    ? 'bg-primary border-primary text-surface'
                    : 'bg-surface border-line text-ink-2 hover:border-line-strong'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{CAT_LABEL[c]}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap mb-5">
          <div className="flex items-center gap-1.5 flex-wrap">
            {STATUS_FILTERS.map(([status, label]) => (
              <button
                key={status}
                type="button"
                onClick={() => setActiveStatus(status)}
                className={`h-9 px-3.5 border border-b-2 rounded-control text-[13.5px] font-semibold whitespace-nowrap transition-all ${
                  activeStatus === status
                    ? 'bg-primary border-primary text-surface'
                    : 'bg-surface border-line text-ink-2 hover:border-line-strong hover:text-ink hover:bg-surface-subtle'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative inline-flex items-center">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Ordina mercati"
              className="h-9 pl-3.5 pr-8 border border-line border-b-2 rounded-control bg-surface appearance-none text-[13.5px] font-semibold text-ink cursor-pointer hover:border-line-strong"
            >
              <option value="liquidity">Più liquidi</option>
              <option value="probability">Più probabili</option>
              <option value="closing">In scadenza</option>
            </select>
            <ChevronDownIcon className="w-4 h-4 absolute right-2.5 pointer-events-none text-ink-2" />
          </div>
        </div>

        {error && (
          <Alert variant="warning" title="Connessione backend non attiva" className="mb-5">
            {error} I mercati verranno caricati automaticamente appena le API saranno disponibili.
          </Alert>
        )}

        {isLoading ? (
          <div className="py-20 flex justify-center">
            <Spinner size="lg" className="text-brand-500" />
          </div>
        ) : filteredMarkets.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-[18px]">
            {filteredMarkets.map((market) => (
              <MarketCard key={market.id} market={market} />
            ))}
          </div>
        ) : (
          <div className="py-14 px-5 text-center text-ink-3 bg-surface border border-line border-b-2 rounded-card">
            <b className="block font-display text-[17px] text-primary mb-1">
              Nessun mercato disponibile
            </b>
            <span>
              {markets.length === 0
                ? 'Non ci sono ancora proposte attive o il backend non è collegato.'
                : 'Prova a modificare i filtri o i termini di ricerca.'}
            </span>
          </div>
        )}
      </section>
    </div>
  );
}
