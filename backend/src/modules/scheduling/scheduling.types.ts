import type { BaseEntity } from '../../common/types';

export interface ClassSession extends BaseEntity {
  title: string;
  topic?: string;
  description?: string;
  /** ISO date-times */
  startsAt: string;
  endsAt: string;
  location?: string;
  meetingUrl?: string;
  status: 'scheduled' | 'cancelled';
  cancellationReason?: string;
  /** Groups classes created together as a weekly series. */
  seriesId?: string;
  reminderSentAt?: string;
}

export interface Announcement extends BaseEntity {
  title: string;
  body: string;
  pinned: boolean;
}

/** "completed" is derived (scheduled and already ended) rather than stored. */
export type ClassDisplayStatus = 'scheduled' | 'cancelled' | 'completed';
