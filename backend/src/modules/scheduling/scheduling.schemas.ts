import { z } from 'zod';
import { clearableText } from '../../common/form-data';

const isoDateTime = z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid date/time');
const optionalText = (max: number) =>
  z.string().trim().max(max).optional().transform((value) => (value ? value : undefined));

const classFields = {
  title: z.string().trim().min(2).max(150),
  topic: optionalText(150),
  description: optionalText(2000),
  startsAt: isoDateTime,
  endsAt: isoDateTime,
  location: optionalText(150),
  meetingUrl: z.string().url().optional().or(z.literal('').transform(() => undefined)),
};

export const createClassSchema = z
  .object({
    ...classFields,
    /** Creates this many additional weekly occurrences (0 = single class). */
    repeatWeeks: z.number().int().min(0).max(52).default(0),
  })
  .refine((v) => new Date(v.endsAt) > new Date(v.startsAt), { message: 'End time must be after start time', path: ['endsAt'] });

export const updateClassSchema = z
  .object({
    title: classFields.title.optional(),
    startsAt: isoDateTime.optional(),
    endsAt: isoDateTime.optional(),
    topic: clearableText(150),
    description: clearableText(2000),
    location: clearableText(150),
    meetingUrl: z.string().url().nullable().optional().or(z.literal('').transform(() => null)),
  })
  .refine((v) => !v.startsAt || !v.endsAt || new Date(v.endsAt) > new Date(v.startsAt), {
    message: 'End time must be after start time',
    path: ['endsAt'],
  });

export const cancelClassSchema = z.object({ reason: optionalText(300) });

export const listClassesQuerySchema = z.object({
  from: isoDateTime.optional(),
  to: isoDateTime.optional(),
  status: z.enum(['scheduled', 'cancelled', 'completed']).optional(),
});

export const announcementSchema = z.object({
  title: z.string().trim().min(2).max(150),
  body: z.string().trim().min(1).max(5000),
  pinned: z.boolean().default(false),
});

export type CreateClassInput = z.infer<typeof createClassSchema>;
export type UpdateClassInput = z.infer<typeof updateClassSchema>;
export type ListClassesQuery = z.infer<typeof listClassesQuerySchema>;
export type AnnouncementInput = z.infer<typeof announcementSchema>;
