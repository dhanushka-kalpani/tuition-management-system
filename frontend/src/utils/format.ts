import { format, formatDistanceToNowStrict, isToday, isTomorrow, isYesterday, parseISO } from 'date-fns';

/** Display helpers used across features. Inputs are ISO strings from the API. */

const toDate = (value: string | Date) => (typeof value === 'string' ? parseISO(value) : value);

export const formatDate = (value: string | Date) => format(toDate(value), 'd MMM yyyy');
export const formatDateTime = (value: string | Date) => format(toDate(value), 'd MMM yyyy, h:mm a');
export const formatTime = (value: string | Date) => format(toDate(value), 'h:mm a');
export const formatMonth = (yyyyMm: string) => format(parseISO(`${yyyyMm}-01`), 'MMM yyyy');
export const timeAgo = (value: string | Date) => formatDistanceToNowStrict(toDate(value), { addSuffix: true });

/** "Today, 3:00 PM" / "Tomorrow, 9:00 AM" / "Mon 4 Mar, 9:00 AM" */
export function formatRelativeDay(value: string | Date): string {
  const date = toDate(value);
  const time = format(date, 'h:mm a');
  if (isToday(date)) return `Today, ${time}`;
  if (isTomorrow(date)) return `Tomorrow, ${time}`;
  if (isYesterday(date)) return `Yesterday, ${time}`;
  return format(date, 'EEE d MMM, h:mm a');
}

export function formatCurrency(amount: number, currency = 'LKR'): string {
  try {
    return new Intl.NumberFormat('en-LK', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/** Compact currency for stat cards: "LKR 24.5K". */
export function formatCompactCurrency(amount: number, currency = 'LKR'): string {
  const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(amount);
  return `${currency} ${compact}`;
}

export const formatPercent = (value: number | null | undefined, digits = 1) =>
  value === null || value === undefined ? '—' : `${Number(value.toFixed(digits))}%`;

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');

export const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "bank-transfer" → "Bank transfer" */
export const humanise = (text: string) => capitalise(text.replace(/-/g, ' '));

/** Today's date as YYYY-MM-DD in the user's local timezone (for date inputs). */
export const todayKey = () => format(new Date(), 'yyyy-MM-dd');

/** Converts an ISO string to the value expected by <input type="datetime-local">. */
export const toDateTimeLocal = (iso: string) => format(parseISO(iso), "yyyy-MM-dd'T'HH:mm");

/** Converts a datetime-local value (local time) to an ISO string. */
export const fromDateTimeLocal = (value: string) => new Date(value).toISOString();
