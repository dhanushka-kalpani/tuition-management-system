import { z } from 'zod';
import { clearableText, formBoolean, formList, formNumber, formText } from '../../common/form-data';

const isoDateTime = z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid date/time');

/** Multipart body (attachments are sent as `files`). */
export const createAssignmentSchema = z.object({
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().min(1).max(5000),
  instructions: formText(5000),
  dueDate: isoDateTime,
  maxMarks: formNumber.pipe(z.number().positive().max(1000).default(100)),
  allowLateSubmissions: formBoolean.transform((v) => v ?? true),
  audience: z.enum(['all', 'selected']).default('all'),
  studentIds: formList.transform((ids) => ids ?? []),
});

export const updateAssignmentSchema = z.object({
  title: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().min(1).max(5000).optional(),
  instructions: clearableText(5000),
  dueDate: isoDateTime.optional(),
  maxMarks: formNumber.pipe(z.number().positive().max(1000).optional()),
  allowLateSubmissions: formBoolean,
  audience: z.enum(['all', 'selected']).optional(),
  studentIds: formList,
  /** Attachment file ids to remove. */
  removeAttachmentIds: formList,
});

export const submitSchema = z.object({ comment: formText(2000) });

export const evaluateSchema = z.object({
  marks: z.number().min(0),
  feedback: z.string().trim().max(3000).optional(),
});

export type CreateAssignmentInput = z.infer<typeof createAssignmentSchema>;
export type UpdateAssignmentInput = z.infer<typeof updateAssignmentSchema>;
