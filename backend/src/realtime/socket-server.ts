import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { Logger } from '../common/logger';
import { TEACHER_USER_ID, type AuthUser } from '../common/types';
import type { AppConfig } from '../config/env';
import type { AuthService } from '../modules/auth/auth.service';
import type { MessagingService } from '../modules/messaging/messaging.service';
import { SocketRealtimeGateway, userRoom } from './realtime-gateway';

/**
 * Socket.IO server.
 *
 * Clients authenticate with a short-lived token from GET /api/auth/socket-token
 * (`io(url, { auth: { token } })`). Each socket joins the room `user:<id>`, so
 * the backend can push to a user regardless of how many tabs they have open.
 */
export function attachSocketServer(
  httpServer: HttpServer,
  config: AppConfig,
  auth: AuthService,
  messaging: MessagingService,
  gateway: SocketRealtimeGateway,
  logger: Logger,
): Server {
  const io = new Server(httpServer, {
    cors: { origin: config.corsOrigins, credentials: true },
    path: '/socket.io',
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string') throw new Error('Missing token');
      socket.data.user = await auth.resolveSession(token, 'socket');
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  // Students only learn whether the teacher is online; only the teacher sees student presence.
  const announcePresence = (user: AuthUser, online: boolean) => {
    const payload = { userId: user.userId, online };
    if (user.role === 'student') io.to(userRoom(TEACHER_USER_ID)).emit('presence', payload);
    else io.emit('presence', payload);
  };

  io.on('connection', (socket) => {
    const user: AuthUser = socket.data.user;
    socket.join(userRoom(user.userId));
    gateway.trackConnection(user.userId, 1);
    announcePresence(user, true);

    socket.on('typing', async (payload: { studentId?: string; isTyping?: boolean }) => {
      if (typeof payload?.studentId !== 'string') return;
      await messaging.relayTyping(user, payload.studentId, Boolean(payload.isTyping)).catch(() => undefined);
    });

    socket.on('disconnect', () => {
      gateway.trackConnection(user.userId, -1);
      if (!gateway.isOnline(user.userId)) announcePresence(user, false);
    });
  });

  gateway.attach(io);
  logger.info('Socket.IO ready');
  return io;
}
