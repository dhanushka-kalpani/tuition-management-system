import { z } from 'zod';
import { nowIso } from '../../common/utils';
import type { Repository } from '../../storage/storage.types';

/** Class-wide preferences editable by the teacher. Stored as a single record. */
export interface ClassSettings {
  id: 'settings';
  className: string;
  currency: string;
  /** Students below this attendance rate (%) are flagged. */
  lowAttendanceThreshold: number;
  /** Percentage needed to pass an exam; used for pass rates and low-performer detection. */
  passMark: number;
  /** Days before a fee's due date that a "due soon" reminder is sent. */
  paymentReminderDays: number;
  updatedAt: string;
}

export const DEFAULT_SETTINGS: Omit<ClassSettings, 'updatedAt'> = {
  id: 'settings',
  className: 'Smart Tuition Class',
  currency: 'LKR',
  lowAttendanceThreshold: 75,
  passMark: 40,
  paymentReminderDays: 3,
};

export const updateSettingsSchema = z
  .object({
    className: z.string().trim().min(2).max(100),
    currency: z.string().trim().toUpperCase().length(3),
    lowAttendanceThreshold: z.number().min(0).max(100),
    passMark: z.number().min(0).max(100),
    paymentReminderDays: z.number().int().min(0).max(30),
  })
  .partial();

export class SettingsService {
  constructor(private readonly settings: Repository<ClassSettings>) {}

  async get(): Promise<ClassSettings> {
    const stored = await this.settings.findById('settings');
    return { ...DEFAULT_SETTINGS, updatedAt: '', ...stored };
  }

  async update(input: z.infer<typeof updateSettingsSchema>): Promise<ClassSettings> {
    const existing = await this.settings.findById('settings');
    if (!existing) {
      return this.settings.insert({ ...DEFAULT_SETTINGS, ...input, updatedAt: nowIso() });
    }
    return this.settings.update('settings', { ...input, updatedAt: nowIso() });
  }
}
