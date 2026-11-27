import { z } from 'zod';

export const createExamSchema = z.object({
  title: z.string().trim().min(2).max(150),
  subject: z.string().trim().min(1).max(80),
  type: z.enum(['exam', 'quiz', 'test', 'assessment']).default('exam'),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD'),
  maxMarks: z.number().positive().max(1000),
  description: z.string().trim().max(1000).optional(),
});

export const updateExamSchema = createExamSchema.partial();

export const saveMarksSchema = z.object({
  entries: z
    .array(
      z.object({
        studentId: z.string().min(1),
        /** null records the student as absent. */
        score: z.number().min(0).nullable(),
        remarks: z.string().trim().max(300).optional(),
      }),
    )
    .min(1)
    .max(500),
});

export const listExamsQuerySchema = z.object({
  subject: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

export type CreateExamInput = z.infer<typeof createExamSchema>;
export type UpdateExamInput = z.infer<typeof updateExamSchema>;
export type SaveMarksInput = z.infer<typeof saveMarksSchema>;
export type ListExamsQuery = z.infer<typeof listExamsQuerySchema>;
