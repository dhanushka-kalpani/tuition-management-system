import type { BaseEntity } from '../../common/types';

export type StudentStatus = 'active' | 'inactive';

export interface Student extends BaseEntity {
  /** Human-friendly unique id shown in the UI, e.g. "STU-0007". */
  studentCode: string;
  fullName: string;
  email: string;
  phone?: string;
  grade?: string;
  school?: string;
  guardianName?: string;
  guardianPhone?: string;
  address?: string;
  notes?: string;
  avatarFileId?: string;
  /** YYYY-MM-DD */
  enrollmentDate: string;
  status: StudentStatus;
}

/** Minimal view other modules use for names and audiences. */
export interface StudentSummary {
  id: string;
  studentCode: string;
  fullName: string;
  email: string;
  status: StudentStatus;
  hasAvatar: boolean;
}

/** Read-only port other modules depend on instead of the full StudentService. */
export interface StudentDirectory {
  getById(id: string): Promise<Student>;
  findById(id: string): Promise<Student | null>;
  listActive(): Promise<Student[]>;
  listAll(): Promise<Student[]>;
  nameMap(): Promise<Map<string, string>>;
}
