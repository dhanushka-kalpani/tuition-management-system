import { round2, sumBy } from '../../common/utils';
import type { Charge, ChargeStatus, ChargeWithBalance, Payment } from './payments.types';

/** Pure payment maths (unit tested). Amounts are rounded to 2 decimals at every step. */

/**
 * Status rules:
 *  - paid:            nothing left to pay
 *  - overdue:         money still owed after the due date (even if partly paid)
 *  - partially-paid:  something paid, rest not yet due
 *  - pending:         nothing paid, not yet due
 */
export function chargeStatus(amount: number, paid: number, dueDate: string, today: string): ChargeStatus {
  const balance = round2(amount - paid);
  if (balance <= 0) return 'paid';
  if (dueDate < today) return 'overdue';
  return paid > 0 ? 'partially-paid' : 'pending';
}

export function withBalances(charges: Charge[], payments: Payment[], today: string): ChargeWithBalance[] {
  const paidByCharge = new Map<string, number>();
  for (const payment of payments) {
    paidByCharge.set(payment.chargeId, round2((paidByCharge.get(payment.chargeId) ?? 0) + payment.amount));
  }
  return charges.map((charge) => {
    const paid = paidByCharge.get(charge.id) ?? 0;
    return {
      ...charge,
      paid,
      balance: Math.max(0, round2(charge.amount - paid)),
      status: chargeStatus(charge.amount, paid, charge.dueDate, today),
    };
  });
}

export function accountTotals(charges: ChargeWithBalance[]) {
  return {
    totalCharged: sumBy(charges, (c) => c.amount),
    totalPaid: sumBy(charges, (c) => Math.min(c.paid, c.amount)),
    outstanding: sumBy(charges, (c) => c.balance),
    overdue: sumBy(charges.filter((c) => c.status === 'overdue'), (c) => c.balance),
  };
}

/** Totals collected per month ("YYYY-MM") for the last `months` months ending at `today`. */
export function collectedByMonth(payments: Payment[], today: string, months = 12) {
  const end = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  const keys = Array.from({ length: months }, (_, index) => {
    const date = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - (months - 1 - index), 1));
    return date.toISOString().slice(0, 7);
  });
  return keys.map((month) => ({
    month,
    amount: sumBy(payments.filter((p) => p.paidOn.startsWith(month)), (p) => p.amount),
  }));
}
