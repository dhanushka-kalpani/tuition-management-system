import type { ChargeStatus, FeeFrequency, PaymentMethod } from '@/types/api';

export const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'bank-transfer', 'card', 'online', 'cheque', 'other'];
export const CHARGE_STATUSES: ChargeStatus[] = ['pending', 'partially-paid', 'overdue', 'paid'];
export const FEE_FREQUENCIES: FeeFrequency[] = ['monthly', 'term', 'one-time'];

/** Radix Select can't use "" as a value, so filters use this sentinel for "no filter". */
export const ALL = 'all';
export const fromFilter = (value: string) => (value === ALL ? undefined : value);

/** Current month as YYYY-MM (local time). */
export function currentPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}
