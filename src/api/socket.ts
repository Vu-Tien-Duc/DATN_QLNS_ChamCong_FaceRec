/**
 * socket.ts - Quản lý kết nối Realtime Socket.IO Client (CSDL v2.5)
 */
import { io, Socket } from 'socket.io-client';
import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../stores/useXacThucStore';
import { clearStoredAuthAndRedirect } from './apiClient';

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    const token =
      useAuthStore.getState().token ||
      sessionStorage.getItem('token') ||
      sessionStorage.getItem('accessToken') ||
      localStorage.getItem('accessToken') ||
      localStorage.getItem('token');

    const socketUrl =
      (import.meta as any).env?.VITE_SOCKET_URL ||
      (typeof window !== 'undefined' && (import.meta as any).env?.DEV && window.location.port === '5173'
        ? `${window.location.protocol}//${window.location.hostname}:5000`
        : window.location.origin);

    socketInstance = io(socketUrl, {
      path: '/socket.io',
      auth: { token },
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 20,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socketInstance.on('connect', () => {
      // console.log('[Socket.IO Realtime] Connected:', socketInstance?.id);
    });

    socketInstance.on('connect_error', () => {
      // Fallback polling silently
    });

    socketInstance.on('auth:force-logout', (payload?: { reason?: string | null }) => {
      clearStoredAuthAndRedirect(payload?.reason || undefined);
    });
  }

  return socketInstance;
}

export function updateSocketAuthToken(token: string) {
  if (socketInstance) {
    socketInstance.auth = { token };
    if (socketInstance.connected) {
      socketInstance.disconnect();
    }
    socketInstance.connect();
  }
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}

export function useSocketEvent<T = any>(event: string, handler: (data: T) => void) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const s = getSocket();
    const stableListener = (data: T) => handlerRef.current(data);
    s.on(event, stableListener);

    return () => {
      s.off(event, stableListener);
    };
  }, [event]);
}

export function useSocketStatus() {
  const [isConnected, setIsConnected] = useState<boolean>(() => {
    return socketInstance ? socketInstance.connected : false;
  });

  useEffect(() => {
    const s = getSocket();

    const onConnect = () => setIsConnected(true);
    const onDisconnect = () => setIsConnected(false);

    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);

    setIsConnected(s.connected);

    return () => {
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
    };
  }, []);

  return isConnected;
}
