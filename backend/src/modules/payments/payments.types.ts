import type { BaseEntity } from '../../common/types';

export type FeeFrequency = 'monthly' | 'term' | 'one-time';
export type PaymentMethod = 'cash' | 'bank-transfer' | 'card' | 'online' | 'cheque' | 'other';
export type ChargeStatus = 'paid' | 'partially-paid' | 'pending' | 'overdue';

/** A class fee definition, e.g. "Monthly tuition – 3000". */
export interface FeePlan extends BaseEntity {
  name: string;
  amount: number;
  frequency: FeeFrequency;
  description?: string;
  active: boolean;
}

/** An amount a student owes (one per student per billing period). */
export interface Charge extends BaseEntity {
  studentId: string;
  feePlanId?: string;
  description: string;
  /** Billing period "YYYY-MM" for monthly fees. */
  period?: string;
  amount: number;
  /** YYYY-MM-DD */
  dueDate: string;
  /** Last reminder stage sent, so each stage is only sent once. */
  reminderStage?: 'due-soon' | 'overdue';
}

/** Money received from a student, always allocated to a charge. */
export interface Payment extends BaseEntity {
  studentId: string;
  chargeId: string;
  amount: number;
  /** YYYY-MM-DD */
  paidOn: string;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
}

export interface ChargeWithBalance extends Charge {
  paid: number;
  balance: number;
  status: ChargeStatus;
}
