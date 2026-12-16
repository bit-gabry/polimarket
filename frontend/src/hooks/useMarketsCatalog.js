import { useState, useEffect, useMemo, useCallback } from 'react';
import { marketService } from '../services/marketService';
import { useMarketEvents } from '../contexts/SocketContext';
import { computeCatalogStats, filterAndSortMarkets } from '../domain/market';

/**
 * Fetches, filters, sorts, and live-updates the campus markets catalog.
 * @param {string} [searchQuery='']
 * @returns {{
 *   markets: object[],
 *   filteredMarkets: object[],
 *   stats: { totalVolumeWei: bigint, openCount: number, totalParticipants: number, categoryCounts: Record<string, number> },
 *   activeCat: string,
 *   setActiveCat: (cat: string) => void,
 *   activeStatus: string,
 *   setActiveStatus: (status: string) => void,
 *   sortBy: string,
 *   setSortBy: (sort: string) => void,
 *   isLoading: boolean,
 *   error: string | null
 * }}
 */
export function useMarketsCatalog(searchQuery = '') {
  const [markets, setMarkets] = useState([]);
  const [activeCat, setActiveCat] = useState('tutti');
  const [activeStatus, setActiveStatus] = useState('ALL');
  const [sortBy, setSortBy] = useState('liquidity');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // silent: live refresh without the loading spinner
  const fetchMarkets = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) {
        setIsLoading(true);
        setError(null);
      }
      const data = await marketService.getMarkets();
      const list = Array.isArray(data) ? data : data?.markets || [];
      // category comes from the draft (default 'studio' in the database)
      setMarkets(list.map((m) => ({ ...m, category: (m.category || 'studio').toLowerCase() })));
    } catch (err) {
      if (!silent) setError(err.message || 'Impossibile caricare i mercati dal server.');
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMarkets();
  }, [fetchMarkets]);

  // new markets, stakes, odds and state changes appear without a manual refresh
  useMarketEvents(() => fetchMarkets({ silent: true }));

  const filteredMarkets = useMemo(
    () =>
      filterAndSortMarkets(markets, {
        category: activeCat,
        status: activeStatus,
        searchQuery,
        sortBy,
      }),
    [markets, activeCat, activeStatus, searchQuery, sortBy]
  );

  const stats = useMemo(() => computeCatalogStats(markets), [markets]);

  return {
    markets,
    filteredMarkets,
    stats,
    activeCat,
    setActiveCat,
    activeStatus,
    setActiveStatus,
    sortBy,
    setSortBy,
    isLoading,
    error,
  };
}
