/**
 * Socket.io Real-Time Context & Provider
 * Manages WebSocket connection to the PoliMarket backend gateway for live updates:
 * - odds:updated
 * - stake:confirmed
 * - market:stateChanged
 * - oracle:attested
 * - oracle:cancelVoted
 * sent to the room of each market, plus `market:event` (any of the above, with
 * its `type`) broadcast to every client for pages that show many markets.
 */

import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { SOCKET_URL } from '../config/constants';

const SocketContext = createContext(null);

/**
 * Manages the Socket.IO connection and tracks joined market rooms across reconnects.
 * @param {{ children: import('react').ReactNode }} props
 */
export function SocketProvider({ children }) {
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  // market rooms this client wants: joined again after every reconnection,
  // because the server forgets the rooms of a disconnected socket
  const roomsRef = useRef(new Set());

  useEffect(() => {
    const socketInstance = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      // keep retrying while the backend restarts (no attempt limit)
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socketInstance.on('connect', () => {
      console.log('Socket.io connected:', socketInstance.id);
      for (const marketId of roomsRef.current) socketInstance.emit('join', marketId);
      setIsConnected(true);
    });

    socketInstance.on('disconnect', () => {
      console.log('Socket.io disconnected');
      setIsConnected(false);
    });

    socketInstance.on('connect_error', (err) => {
      console.warn('Socket connection error (backend may still be starting):', err.message);
      setIsConnected(false);
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
    };
  }, []);

  const subscribeToMarket = useCallback(
    (marketId) => {
      const id = String(marketId);
      roomsRef.current.add(id);
      if (socket?.connected) socket.emit('join', id);
    },
    [socket]
  );

  const unsubscribeFromMarket = useCallback(
    (marketId) => {
      const id = String(marketId);
      roomsRef.current.delete(id);
      if (socket?.connected) socket.emit('leave', id);
    },
    [socket]
  );

  const value = {
    socket,
    isConnected,
    subscribeToMarket,
    unsubscribeFromMarket,
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

/**
 * Returns the Socket.IO client, connection state, and room subscription helpers.
 */
export function useSocket() {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
}

/**
 * Calls `onChange` when market data may have changed:
 *  - for every `market:event` broadcast (optionally only some `types`);
 *  - after a reconnection, since Pub/Sub messages sent while offline are lost.
 * Bursts of events (e.g. several stakes in one block) are merged into one call
 * after `debounceMs`. The handler receives the last event, or null after a
 * reconnection.
 *
 * @param {(event: object | null) => void} onChange
 * @param {{ types?: string[], debounceMs?: number }} [options]
 */
export function useMarketEvents(onChange, { types, debounceMs = 400 } = {}) {
  const { socket } = useSocket();
  const handlerRef = useRef(onChange);
  handlerRef.current = onChange;
  const typesKey = types ? types.join(',') : '';

  useEffect(() => {
    if (!socket) return undefined;
    const wanted = typesKey ? new Set(typesKey.split(',')) : null;
    let timer = null;
    let lastEvent = null;
    let connectedOnce = socket.connected;

    const schedule = (event) => {
      lastEvent = event;
      clearTimeout(timer);
      timer = setTimeout(() => handlerRef.current(lastEvent), debounceMs);
    };
    const onEvent = (event) => {
      if (!wanted || wanted.has(event?.type)) schedule(event);
    };
    const onConnect = () => {
      if (connectedOnce) schedule(null); // reconnection: reload what may have been missed
      connectedOnce = true;
    };

    socket.on('market:event', onEvent);
    socket.on('connect', onConnect);
    return () => {
      clearTimeout(timer);
      socket.off('market:event', onEvent);
      socket.off('connect', onConnect);
    };
  }, [socket, typesKey, debounceMs]);
}
