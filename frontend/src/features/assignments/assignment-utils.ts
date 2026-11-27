import { differenceInHours, formatDistanceToNowStrict, parseISO } from 'date-fns';

export interface DueInfo {
  overdue: boolean;
  /** Due within the next 48 hours. */
  soon: boolean;
  label: string;
}

/** Human-friendly deadline description, e.g. "Due in 3 days" or "Overdue by 2 hours". */
export function dueInfo(dueDate: string, now = new Date()): DueInfo {
  const due = parseISO(dueDate);
  const overdue = due.getTime() < now.getTime();
  const distance = formatDistanceToNowStrict(due);
  return {
    overdue,
    soon: !overdue && differenceInHours(due, now) <= 48,
    label: overdue ? `Overdue by ${distance}` : `Due in ${distance}`,
  };
}

/** Default deadline for a new assignment: one week from now at 6 pm local time. */
export function defaultDueDate(): Date {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  date.setHours(18, 0, 0, 0);
  return date;
}

/** Share of `part` in `whole` as 0–100 (0 when `whole` is 0). */
export const percentage = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
