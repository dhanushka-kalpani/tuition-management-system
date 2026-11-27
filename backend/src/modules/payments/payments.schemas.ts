import { z } from 'zod';

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');
const period = z.string().regex(/^\d{4}-\d{2}$/, 'Expected YYYY-MM');
const money = z.number().positive().max(10_000_000).transform((v) => Math.round(v * 100) / 100);
const optionalText = (max: number) =>
  z.string().trim().max(max).optional().transform((value) => (value ? value : undefined));

export const feePlanSchema = z.object({
  name: z.string().trim().min(2).max(100),
  amount: money,
  frequency: z.enum(['monthly', 'term', 'one-time']),
  description: optionalText(500),
  active: z.boolean().default(true),
});

export const createChargeSchema = z.object({
  studentId: z.string().min(1),
  feePlanId: z.string().optional(),
  description: z.string().trim().min(2).max(150),
  period: period.optional(),
  amount: money,
  dueDate: dateOnly,
});

export const updateChargeSchema = createChargeSchema.omit({ studentId: true }).partial();

export const generateChargesSchema = z.object({
  feePlanId: z.string().min(1),
  period: period.optional(),
  dueDate: dateOnly,
  /** Defaults to every active student. */
  studentIds: z.array(z.string()).optional(),
});

export const recordPaymentSchema = z.object({
  studentId: z.string().min(1),
  chargeId: z.string().min(1),
  amount: money,
  paidOn: dateOnly,
  method: z.enum(['cash', 'bank-transfer', 'card', 'online', 'cheque', 'other']),
  reference: optionalText(100),
  notes: optionalText(500),
});

export const updatePaymentSchema = recordPaymentSchema.omit({ studentId: true, chargeId: true }).partial();

export const chargeQuerySchema = z.object({
  studentId: z.string().optional(),
  status: z.enum(['paid', 'partially-paid', 'pending', 'overdue']).optional(),
  period: period.optional(),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
});

export const paymentQuerySchema = z.object({
  studentId: z.string().optional(),
  method: z.enum(['cash', 'bank-transfer', 'card', 'online', 'cheque', 'other']).optional(),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
});

export type FeePlanInput = z.infer<typeof feePlanSchema>;
export type CreateChargeInput = z.infer<typeof createChargeSchema>;
export type UpdateChargeInput = z.infer<typeof updateChargeSchema>;
export type GenerateChargesInput = z.infer<typeof generateChargesSchema>;
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
export type UpdatePaymentInput = z.infer<typeof updatePaymentSchema>;
export type ChargeQuery = z.infer<typeof chargeQuerySchema>;
export type PaymentQuery = z.infer<typeof paymentQuerySchema>;
