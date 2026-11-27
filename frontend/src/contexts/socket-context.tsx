import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { queryKeys } from '@/services/query-keys';
import { connectSocket } from '@/services/socket';
import type { AppNotification } from '@/types/api';
import { useAuth } from './auth-context';

interface SocketContextValue {
  socket: Socket | null;
  connected: boolean;
  /** User ids currently online (the teacher sees students; students see the teacher). */
  onlineUsers: Set<string>;
}

const SocketContext = createContext<SocketContextValue>({ socket: null, connected: false, onlineUsers: new Set() });

/**
 * Maintains one Socket.IO connection per signed-in user and keeps React Query
 * caches fresh when real-time events arrive (new messages, notifications).
 */
export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!user) return;
    let active = true;
    let instance: Socket | null = null;

    connectSocket()
      .then((created) => {
        if (!active) return created.close();
        instance = created;
        setSocket(created);
        created.on('connect', () => setConnected(true));
        created.on('disconnect', () => setConnected(false));

        created.on('notification:new', (notification: AppNotification) => {
          queryClient.invalidateQueries({ queryKey: ['notifications'] });
          queryClient.invalidateQueries({ queryKey: ['dashboard'] });
          // Chat messages already show in the chat window; avoid a duplicate toast there.
          if (notification.type !== 'message' || !window.location.pathname.endsWith('/messages')) {
            toast(notification.title, { description: notification.body });
          }
        });
        created.on('message:new', () => {
          queryClient.invalidateQueries({ queryKey: queryKeys.conversations });
          queryClient.invalidateQueries({ queryKey: queryKeys.unreadMessages });
        });
        created.on('message:read', () => queryClient.invalidateQueries({ queryKey: ['messages'] }));
        created.on('presence', ({ userId, online }: { userId: string; online: boolean }) =>
          setOnlineUsers((current) => {
            const next = new Set(current);
            if (online) next.add(userId);
            else next.delete(userId);
            return next;
          }),
        );
      })
      .catch(() => setConnected(false));

    return () => {
      active = false;
      instance?.close();
      setSocket(null);
      setConnected(false);
    };
  }, [user, queryClient]);

  return <SocketContext.Provider value={{ socket, connected, onlineUsers }}>{children}</SocketContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useSocket = () => useContext(SocketContext);
