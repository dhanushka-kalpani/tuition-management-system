import { io, type Socket } from 'socket.io-client';
import { api } from './api-client';

/**
 * Creates an authenticated Socket.IO connection.
 *
 * The session cookie is httpOnly, so we first fetch a short-lived socket token
 * from the API. In development Vite proxies /socket.io; in production set
 * VITE_SOCKET_URL to the backend origin because Vercel can't proxy WebSockets.
 */
export async function connectSocket(): Promise<Socket> {
  const { token } = await api.get<{ token: string }>('/auth/socket-token');
  const url = import.meta.env.VITE_SOCKET_URL || window.location.origin;
  return io(url, {
    path: '/socket.io',
    // Re-fetch a fresh token on every (re)connection attempt.
    auth: async (callback) => {
      try {
        const fresh = await api.get<{ token: string }>('/auth/socket-token');
        callback({ token: fresh.token });
      } catch {
        callback({ token });
      }
    },
    transports: ['websocket', 'polling'],
    withCredentials: true,
  });
}
