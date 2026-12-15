import { useState, useEffect, useCallback } from 'react';
import { marketService } from '../services/marketService';
import { useSocket, useMarketEvents } from '../contexts/SocketContext';

/**
 * Loads a single market's detail, stakes, and attestations and subscribes to live Socket.IO room updates.
 * @param {string|number} marketId
 * @returns {{
 *   market: object | null,
 *   stakes: object[],
 *   attestations: object[],
 *   isLoading: boolean,
 *   error: string | null,
 *   reloadMarket: (options?: { silent?: boolean }) => Promise<void>
 * }}
 */
export function useMarketDetail(marketId) {
  const { socket, isConnected, subscribeToMarket, unsubscribeFromMarket } = useSocket();

  const [market, setMarket] = useState(null);
  const [stakes, setStakes] = useState([]);
  const [attestations, setAttestations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // silent: reload without the full-page spinner (live refresh)
  const loadMarket = useCallback(
    async ({ silent = false } = {}) => {
      try {
        if (!silent) setIsLoading(true);
        setError(null);
        const data = await marketService.getMarketById(marketId);
        setMarket(data.market);
        if (Array.isArray(data?.stakes)) {
          setStakes(data.stakes);
        }
        if (Array.isArray(data?.attestations)) {
          setAttestations(data.attestations);
        }
      } catch (err) {
        if (!silent) setError(err.message || 'Impossibile recuperare i dettagli del mercato.');
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    [marketId]
  );

  useEffect(() => {
    loadMarket();
  }, [loadMarket]);

  // Room events update this page one by one (below); after a reconnection the
  // events sent while offline are lost, so the market is reloaded once.
  useMarketEvents(
    useCallback(
      (event) => {
        if (event === null) loadMarket({ silent: true });
      },
      [loadMarket]
    )
  );

  useEffect(() => {
    if (!socket || !isConnected) return undefined;

    subscribeToMarket(marketId);

    // Socket.io rooms are per market: the payload is the event `data`, without
    // the envelope, so there is no marketId to filter on.
    const handleOddsUpdated = (payload) => {
      setMarket((prev) => (prev ? { ...prev, ...payload } : prev));
    };
    const handleStateChanged = (payload) => {
      setMarket((prev) => (prev ? { ...prev, ...payload } : prev));
    };
    // new rows for "Puntate recenti" and the quorum bar, without reloading
    const handleStakeConfirmed = (payload) => {
      const stake = { ...payload, blockTime: new Date().toISOString() };
      setStakes((prev) =>
        prev.some((s) => s.txHash && s.txHash === stake.txHash) ? prev : [stake, ...prev]
      );
    };
    const handleOracleAttested = (payload) => {
      setAttestations((prev) =>
        prev.some((a) => a.txHash && a.txHash === payload.txHash) ? prev : [...prev, payload]
      );
      setMarket((prev) =>
        prev ? { ...prev, attestationCount: payload.attestationCount } : prev
      );
    };

    socket.on('odds:updated', handleOddsUpdated);
    socket.on('market:stateChanged', handleStateChanged);
    socket.on('stake:confirmed', handleStakeConfirmed);
    socket.on('oracle:attested', handleOracleAttested);

    return () => {
      unsubscribeFromMarket(marketId);
      socket.off('odds:updated', handleOddsUpdated);
      socket.off('market:stateChanged', handleStateChanged);
      socket.off('stake:confirmed', handleStakeConfirmed);
      socket.off('oracle:attested', handleOracleAttested);
    };
  }, [marketId, socket, isConnected, subscribeToMarket, unsubscribeFromMarket]);

  return {
    market,
    stakes,
    attestations,
    isLoading,
    error,
    reloadMarket: loadMarket,
  };
}
