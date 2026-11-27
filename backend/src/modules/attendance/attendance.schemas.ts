import { z } from 'zod';

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

export const attendanceRecordSchema = z.object({
  studentId: z.string().min(1),
  status: z.enum(['present', 'absent', 'late']),
  note: z.string().trim().max(200).optional(),
});

export const createSessionSchema = z.object({
  date: dateOnly,
  title: z.string().trim().min(1).max(150),
  scheduleId: z.string().optional(),
  notes: z.string().trim().max(500).optional(),
  records: z.array(attendanceRecordSchema).max(500).default([]),
});

export const updateSessionSchema = createSessionSchema.omit({ records: true }).partial();

export const saveRecordsSchema = z.object({ records: z.array(attendanceRecordSchema).min(1).max(500) });

export const dateRangeQuerySchema = z.object({
  from: dateOnly.optional(),
  to: dateOnly.optional(),
});

export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type UpdateSessionInput = z.infer<typeof updateSessionSchema>;
export type DateRange = z.infer<typeof dateRangeQuerySchema>;
