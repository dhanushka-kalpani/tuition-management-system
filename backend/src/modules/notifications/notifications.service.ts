import { notFound } from '../../common/errors';
import type { Audience } from '../../common/events';
import type { BaseEntity } from '../../common/types';
import { newId, nowIso, paginate, sortByDesc } from '../../common/utils';
import type { RealtimeGateway } from '../../realtime/realtime-gateway';
import type { Repository } from '../../storage/storage.types';
import type { StudentDirectory } from '../students/students.types';

export type NotificationType =
  | 'assignment'
  | 'resource'
  | 'schedule'
  | 'announcement'
  | 'message'
  | 'exam'
  | 'payment'
  | 'student'
  | 'system';

export interface Notification extends BaseEntity {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  /** Frontend route to open when the notification is clicked. */
  link?: string;
  /** Groups notifications so repeated events (e.g. many chat messages) don't flood the list. */
  groupKey?: string;
  readAt?: string;
}

export interface NotificationInput {
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
  groupKey?: string;
}

const RETENTION_DAYS = 90;

/** Stores in-app notifications and pushes them live over Socket.IO. */
export class NotificationService {
  constructor(
    private readonly notifications: Repository<Notification>,
    private readonly students: StudentDirectory,
    private readonly realtime: RealtimeGateway,
  ) {}

  async notify(userIds: string[], input: NotificationInput): Promise<void> {
    const recipients = [...new Set(userIds)];
    if (recipients.length === 0) return;

    // Skip recipients who already have an unread notification in the same group.
    if (input.groupKey) {
      const existing = await this.notifications.findMany((n) => n.groupKey === input.groupKey && !n.readAt);
      const alreadyNotified = new Set(existing.map((n) => n.userId));
      recipients.splice(0, recipients.length, ...recipients.filter((id) => !alreadyNotified.has(id)));
      if (recipients.length === 0) return;
    }

    const now = nowIso();
    const created = await this.notifications.insertMany(
      recipients.map((userId) => ({ id: newId(), userId, ...input, createdAt: now, updatedAt: now })),
    );
    for (const notification of created) {
      this.realtime.emitToUser(notification.userId, 'notification:new', notification);
    }
  }

  /** Expands an audience ("all" or explicit ids) into active student ids. */
  async resolveAudience(audience: Audience): Promise<string[]> {
    const active = await this.students.listActive();
    if (audience === 'all') return active.map((s) => s.id);
    const activeIds = new Set(active.map((s) => s.id));
    return audience.filter((id) => activeIds.has(id));
  }

  async list(userId: string, options: { unreadOnly?: boolean; page: number; pageSize: number }) {
    const items = await this.notifications.findMany((n) => n.userId === userId && (!options.unreadOnly || !n.readAt));
    return paginate(sortByDesc(items, (n) => n.createdAt), options.page, options.pageSize);
  }

  async recent(userId: string, limit: number): Promise<Notification[]> {
    const items = await this.notifications.findMany((n) => n.userId === userId);
    return sortByDesc(items, (n) => n.createdAt).slice(0, limit);
  }

  unreadCount(userId: string): Promise<number> {
    return this.notifications.count((n) => n.userId === userId && !n.readAt);
  }

  async markRead(userId: string, id: string): Promise<Notification> {
    const notification = await this.notifications.findById(id);
    if (!notification || notification.userId !== userId) throw notFound('Notification');
    if (notification.readAt) return notification;
    return this.notifications.update(id, { readAt: nowIso(), updatedAt: nowIso() });
  }

  markAllRead(userId: string): Promise<number> {
    const now = nowIso();
    return this.notifications.updateMany((n) => n.userId === userId && !n.readAt, { readAt: now, updatedAt: now });
  }

  /** Marks message notifications from a conversation as read once the user opens that conversation. */
  async markGroupRead(userId: string, groupKey: string): Promise<void> {
    const now = nowIso();
    await this.notifications.updateMany((n) => n.userId === userId && n.groupKey === groupKey && !n.readAt, {
      readAt: now,
      updatedAt: now,
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    const notification = await this.notifications.findById(id);
    if (!notification || notification.userId !== userId) throw notFound('Notification');
    await this.notifications.delete(id);
  }

  /** Housekeeping: drop read notifications older than the retention period. */
  async prune(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - RETENTION_DAYS * 86400000).toISOString();
    return this.notifications.deleteMany((n) => Boolean(n.readAt) && n.createdAt < cutoff);
  }
}
