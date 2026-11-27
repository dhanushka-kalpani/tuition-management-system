import { randomUUID } from 'node:crypto';
import type { PageMeta } from './types';

export const newId = (): string => randomUUID();

export const nowIso = (): string => new Date().toISOString();

/** Rounds to 2 decimal places, avoiding binary floating point artefacts (e.g. 0.1 + 0.2). */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Percentage rounded to 1 decimal; returns 0 when the denominator is 0. */
export function percentage(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 1000) / 10;
}

export function average(values: number[]): number {
  if (values.length === 0) return 0;
  return round2(values.reduce((sum, v) => sum + v, 0) / values.length);
}

export function sumBy<T>(items: T[], selector: (item: T) => number): number {
  return round2(items.reduce((sum, item) => sum + selector(item), 0));
}

export function groupBy<T, K extends string>(items: T[], keyOf: (item: T) => K): Record<K, T[]> {
  return items.reduce(
    (groups, item) => {
      const key = keyOf(item);
      (groups[key] ??= []).push(item);
      return groups;
    },
    {} as Record<K, T[]>,
  );
}

/** Case-insensitive "contains" match across several text fields. */
export function matchesSearch(search: string | undefined, ...fields: Array<string | undefined>): boolean {
  if (!search) return true;
  const needle = search.trim().toLowerCase();
  return fields.some((field) => field?.toLowerCase().includes(needle));
}

export function paginate<T>(items: T[], page: number, pageSize: number): { items: T[]; meta: PageMeta } {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), meta: { page: safePage, pageSize, total, totalPages } };
}

/** "YYYY-MM-DD" for a date (UTC). */
export const toDateKey = (date: Date | string): string => new Date(date).toISOString().slice(0, 10);

/** "YYYY-MM" for a date (UTC). */
export const toMonthKey = (date: Date | string): string => new Date(date).toISOString().slice(0, 7);

/** True when an ISO date/datetime falls inside the optional inclusive [from, to] date range. */
export function inDateRange(value: string, from?: string, to?: string): boolean {
  const key = value.slice(0, 10);
  if (from && key < from.slice(0, 10)) return false;
  if (to && key > to.slice(0, 10)) return false;
  return true;
}

export function sortByDesc<T>(items: T[], selector: (item: T) => string | number): T[] {
  return [...items].sort((a, b) => (selector(a) < selector(b) ? 1 : selector(a) > selector(b) ? -1 : 0));
}

export function sortByAsc<T>(items: T[], selector: (item: T) => string | number): T[] {
  return [...items].sort((a, b) => (selector(a) > selector(b) ? 1 : selector(a) < selector(b) ? -1 : 0));
}

/**
 * Applies a partial update coming from an edit form:
 *  - `undefined` → field left unchanged
 *  - `null`      → field cleared (removed from the record)
 *  - any value   → field replaced
 */
export function applyPatch<T extends object>(current: T, patch: Record<string, unknown>): T {
  const next = { ...current } as Record<string, unknown>;
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if (value === null) delete next[key];
    else next[key] = value;
  }
  return next as T;
}
