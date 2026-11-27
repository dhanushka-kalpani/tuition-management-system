import { badRequest, notFound } from '../../common/errors';
import type { EventBus } from '../../common/events';
import { newId, nowIso, sortByAsc, sortByDesc } from '../../common/utils';
import type { Repository } from '../../storage/storage.types';
import type { AnnouncementInput, CreateClassInput, ListClassesQuery, UpdateClassInput } from './scheduling.schemas';
import type { Announcement, ClassDisplayStatus, ClassSession } from './scheduling.types';

const WEEK_MS = 7 * 24 * 3600 * 1000;
const REMINDER_WINDOW_MS = 24 * 3600 * 1000;

export function displayStatus(session: ClassSession, now = new Date()): ClassDisplayStatus {
  if (session.status === 'cancelled') return 'cancelled';
  return new Date(session.endsAt) < now ? 'completed' : 'scheduled';
}

/** Class timetable and announcements. */
export class SchedulingService {
  constructor(
    private readonly classes: Repository<ClassSession>,
    private readonly announcements: Repository<Announcement>,
    private readonly events: EventBus,
  ) {}

  // ------------------------------------------------------------------ classes

  async list(query: ListClassesQuery = {}, now = new Date()) {
    const from = query.from ? new Date(query.from) : null;
    const to = query.to ? new Date(query.to) : null;
    const items = await this.classes.findMany(
      (c) => (!from || new Date(c.endsAt) >= from) && (!to || new Date(c.startsAt) <= to),
    );
    return sortByAsc(items, (c) => c.startsAt)
      .map((c) => ({ ...c, displayStatus: displayStatus(c, now) }))
      .filter((c) => !query.status || c.displayStatus === query.status);
  }

  async upcoming(limit: number, now = new Date()) {
    const items = await this.classes.findMany((c) => c.status === 'scheduled' && new Date(c.endsAt) >= now);
    return sortByAsc(items, (c) => c.startsAt)
      .slice(0, limit)
      .map((c) => ({ ...c, displayStatus: displayStatus(c, now) }));
  }

  async recent(limit: number, now = new Date()) {
    const items = await this.classes.findMany((c) => new Date(c.endsAt) < now);
    return sortByDesc(items, (c) => c.startsAt)
      .slice(0, limit)
      .map((c) => ({ ...c, displayStatus: displayStatus(c, now) }));
  }

  countConducted(now = new Date()): Promise<number> {
    return this.classes.count((c) => c.status === 'scheduled' && new Date(c.endsAt) < now);
  }

  async get(id: string): Promise<ClassSession> {
    const session = await this.classes.findById(id);
    if (!session) throw notFound('Class');
    return session;
  }

  /** Creates a class, optionally repeating weekly. Students are notified once for the first occurrence. */
  async create(input: CreateClassInput): Promise<ClassSession[]> {
    const { repeatWeeks, ...fields } = input;
    const start = new Date(fields.startsAt).getTime();
    const end = new Date(fields.endsAt).getTime();
    const seriesId = repeatWeeks > 0 ? newId() : undefined;
    const now = nowIso();

    const sessions: ClassSession[] = Array.from({ length: repeatWeeks + 1 }, (_, week) => ({
      ...fields,
      id: newId(),
      startsAt: new Date(start + week * WEEK_MS).toISOString(),
      endsAt: new Date(end + week * WEEK_MS).toISOString(),
      status: 'scheduled',
      seriesId,
      createdAt: now,
      updatedAt: now,
    }));
    await this.classes.insertMany(sessions);

    const first = sessions[0];
    const title = repeatWeeks > 0 ? `${first.title} (weekly, ${sessions.length} classes)` : first.title;
    this.events.emit('schedule.created', { scheduleId: first.id, title, startsAt: first.startsAt });
    return sessions;
  }

  async update(id: string, input: UpdateClassInput): Promise<ClassSession> {
    const current = await this.get(id);
    const startsAt = input.startsAt ? new Date(input.startsAt).toISOString() : current.startsAt;
    const endsAt = input.endsAt ? new Date(input.endsAt).toISOString() : current.endsAt;
    if (new Date(endsAt) <= new Date(startsAt)) throw badRequest('End time must be after start time');

    const timeChanged = startsAt !== current.startsAt || endsAt !== current.endsAt;
    const updated = await this.classes.update(id, {
      ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)),
      startsAt,
      endsAt,
      ...(timeChanged ? { reminderSentAt: undefined } : {}),
      updatedAt: nowIso(),
    });
    if (timeChanged && current.status === 'scheduled') {
      this.events.emit('schedule.changed', { scheduleId: id, title: updated.title, startsAt, change: 'updated' });
    }
    return updated;
  }

  async cancel(id: string, reason?: string): Promise<ClassSession> {
    const current = await this.get(id);
    if (current.status === 'cancelled') return current;
    const cancelled = await this.classes.update(id, { status: 'cancelled', cancellationReason: reason, updatedAt: nowIso() });
    this.events.emit('schedule.changed', { scheduleId: id, title: current.title, startsAt: current.startsAt, change: 'cancelled' });
    return cancelled;
  }

  async restore(id: string): Promise<ClassSession> {
    await this.get(id);
    return this.classes.update(id, { status: 'scheduled', cancellationReason: undefined, updatedAt: nowIso() });
  }

  async remove(id: string): Promise<void> {
    if (!(await this.classes.delete(id))) throw notFound('Class');
  }

  /** Sends one "upcoming class" notification per class, within 24 hours of its start. */
  async runUpcomingReminders(now = new Date()): Promise<number> {
    const due = await this.classes.findMany((c) => {
      const startsIn = new Date(c.startsAt).getTime() - now.getTime();
      return c.status === 'scheduled' && !c.reminderSentAt && startsIn > 0 && startsIn <= REMINDER_WINDOW_MS;
    });
    for (const session of due) {
      this.events.emit('schedule.upcoming', { scheduleId: session.id, title: session.title, startsAt: session.startsAt });
    }
    const ids = new Set(due.map((c) => c.id));
    if (ids.size) await this.classes.updateMany((c) => ids.has(c.id), { reminderSentAt: now.toISOString() });
    return due.length;
  }

  // ------------------------------------------------------------------ announcements

  async listAnnouncements(limit?: number) {
    const items = await this.announcements.findAll();
    const sorted = [...items].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
    return limit ? sorted.slice(0, limit) : sorted;
  }

  async createAnnouncement(input: AnnouncementInput): Promise<Announcement> {
    const now = nowIso();
    const announcement = await this.announcements.insert({ ...input, id: newId(), createdAt: now, updatedAt: now });
    this.events.emit('announcement.published', { announcementId: announcement.id, title: announcement.title });
    return announcement;
  }

  async updateAnnouncement(id: string, input: Partial<AnnouncementInput>): Promise<Announcement> {
    if (!(await this.announcements.findById(id))) throw notFound('Announcement');
    return this.announcements.update(id, { ...input, updatedAt: nowIso() });
  }

  async removeAnnouncement(id: string): Promise<void> {
    if (!(await this.announcements.delete(id))) throw notFound('Announcement');
  }
}
