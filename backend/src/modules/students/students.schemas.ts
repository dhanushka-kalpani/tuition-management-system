import { z } from 'zod';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));

const phone = z
  .string()
  .trim()
  .regex(/^[+\d][\d\s-]{6,19}$/, 'Invalid phone number')
  .optional()
  .or(z.literal('').transform(() => undefined));

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

const studentFields = {
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone,
  grade: optionalText(40),
  school: optionalText(120),
  guardianName: optionalText(120),
  guardianPhone: phone,
  address: optionalText(250),
  notes: optionalText(1000),
  enrollmentDate: dateOnly.optional(),
};

export const createStudentSchema = z.object({
  ...studentFields,
  /** Optional initial password; if omitted a temporary one is generated and returned once. */
  password: z.string().min(8).max(100).optional(),
});

export const updateStudentSchema = z.object(studentFields).partial();

export const listStudentsQuerySchema = z.object({
  search: z.string().optional(),
  status: z.enum(['active', 'inactive']).optional(),
  grade: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(20),
});

export const updateStatusSchema = z.object({ status: z.enum(['active', 'inactive']) });

export const resetPasswordSchema = z.object({ password: z.string().min(8).max(100).optional() });

export type CreateStudentInput = z.infer<typeof createStudentSchema>;
export type UpdateStudentInput = z.infer<typeof updateStudentSchema>;
export type ListStudentsQuery = z.infer<typeof listStudentsQuerySchema>;
