import type { BaseEntity } from '../../common/types';

export type AttendanceStatus = 'present' | 'absent' | 'late';

export interface AttendanceRecord {
  studentId: string;
  status: AttendanceStatus;
  note?: string;
}

/** One class meeting and who attended it. Records are embedded so a session is saved in one write. */
export interface AttendanceSession extends BaseEntity {
  /** YYYY-MM-DD */
  date: string;
  title: string;
  /** Optional link to the scheduled class this session belongs to. */
  scheduleId?: string;
  notes?: string;
  records: AttendanceRecord[];
}

export interface AttendanceTally {
  total: number;
  present: number;
  absent: number;
  late: number;
  /** (present + late) / total, as a percentage. Late arrivals count as attended. */
  attendanceRate: number;
}
