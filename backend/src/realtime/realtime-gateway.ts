import type { Server } from 'socket.io';

/**
 * Pushes real-time events to connected users.
 *
 * Modules depend on this small interface rather than on Socket.IO so they can
 * be unit-tested without a socket server. The Socket.IO server is attached
 * once the HTTP server starts (see realtime/socket-server.ts).
 */
export interface RealtimeGateway {
  emitToUser(userId: string, event: RealtimeEvent, payload: unknown): void;
  isOnline(userId: string): boolean;
}

export type RealtimeEvent =
  | 'message:new'
  | 'message:read'
  | 'notification:new'
  | 'typing'
  | 'presence';

export const userRoom = (userId: string): string => `user:${userId}`;

export class SocketRealtimeGateway implements RealtimeGateway {
  private io: Server | null = null;
  private readonly connections = new Map<string, number>();

  attach(io: Server): void {
    this.io = io;
  }

  emitToUser(userId: string, event: RealtimeEvent, payload: unknown): void {
    this.io?.to(userRoom(userId)).emit(event, payload);
  }

  isOnline(userId: string): boolean {
    return (this.connections.get(userId) ?? 0) > 0;
  }

  trackConnection(userId: string, delta: 1 | -1): void {
    const next = (this.connections.get(userId) ?? 0) + delta;
    if (next <= 0) this.connections.delete(userId);
    else this.connections.set(userId, next);
  }
}
