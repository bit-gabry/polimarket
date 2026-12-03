/**
 * Socket.io Real-Time Context & Provider
 * Manages WebSocket connection to the PoliMarket backend gateway for live updates:
 * - odds:updated
 * - stake:confirmed
 * - market:stateChanged
 * - oracle:attested
 */

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { SOCKET_URL } from '../config/constants';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const socketInstance = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socketInstance.on('connect', () => {
      console.log('Socket.io connected:', socketInstance.id);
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
      if (socket && isConnected) {
        socket.emit('subscribe:market', { marketId });
      }
    },
    [socket, isConnected]
  );

  const unsubscribeFromMarket = useCallback(
    (marketId) => {
      if (socket && isConnected) {
        socket.emit('unsubscribe:market', { marketId });
      }
    },
    [socket, isConnected]
  );

  const value = {
    socket,
    isConnected,
    subscribeToMarket,
    unsubscribeFromMarket,
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
}
