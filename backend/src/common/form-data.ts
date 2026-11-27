import { z } from 'zod';

/**
 * Zod helpers for multipart/form-data bodies, where every field arrives as a
 * string. Lists may be sent as a JSON array string, comma-separated text or
 * repeated fields.
 */
export const formList = z.preprocess((value) => {
  if (value === undefined || value === '') return undefined;
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.startsWith('[')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return value;
      }
    }
    return trimmed.split(',').map((item) => item.trim()).filter(Boolean);
  }
  return value;
}, z.array(z.string().min(1)).max(500).optional());

export const formBoolean = z.preprocess(
  (value) => (value === 'true' || value === true ? true : value === 'false' || value === false ? false : value),
  z.boolean().optional(),
);

export const formNumber = z.preprocess(
  (value) => (value === '' || value === undefined ? undefined : Number(value)),
  z.number().finite().optional(),
);

/** Empty strings from HTML forms become undefined. */
export const formText = (max: number) =>
  z.preprocess((value) => (typeof value === 'string' && value.trim() === '' ? undefined : value), z.string().trim().max(max).optional());

/**
 * For edit forms: an empty string means "clear this field" (→ null, see applyPatch),
 * while an omitted field means "leave unchanged".
 */
export const clearableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((value) => (value === '' ? null : value));
