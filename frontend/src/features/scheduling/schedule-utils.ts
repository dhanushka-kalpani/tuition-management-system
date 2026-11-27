import { endOfMonth, endOfWeek, isSameDay, parseISO, startOfMonth, startOfWeek } from 'date-fns';
import type { ClassSession } from '@/types/api';

export type CalendarView = 'week' | 'month';

const WEEK_OPTIONS = { weekStartsOn: 1 as const };

/** Visible date range for a view: one week, or the full weeks covering a month. */
export function visibleRange(view: CalendarView, cursor: Date): { start: Date; end: Date } {
  if (view === 'week') return { start: startOfWeek(cursor, WEEK_OPTIONS), end: endOfWeek(cursor, WEEK_OPTIONS) };
  return { start: startOfWeek(startOfMonth(cursor), WEEK_OPTIONS), end: endOfWeek(endOfMonth(cursor), WEEK_OPTIONS) };
}

export const classesOnDay = (classes: ClassSession[], day: Date) => classes.filter((c) => isSameDay(parseISO(c.startsAt), day));

/** Colour treatment by status: scheduled = primary, completed = muted, cancelled = red + struck through. */
export function classTone(session: ClassSession): string {
  switch (session.displayStatus) {
    case 'cancelled':
      return 'border-destructive/30 bg-destructive/10 text-destructive line-through decoration-destructive/60';
    case 'completed':
      return 'border-border bg-muted text-muted-foreground';
    default:
      return 'border-primary/30 bg-primary/10 text-primary';
  }
}

/** Next full hour from now – a sensible default start time. */
export function nextHour(): Date {
  const date = new Date();
  date.setHours(date.getHours() + 1, 0, 0, 0);
  return date;
}
