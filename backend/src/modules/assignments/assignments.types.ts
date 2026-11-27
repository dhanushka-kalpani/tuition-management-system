import type { Targeted } from '../../common/audience';
import type { BaseEntity, FileReference } from '../../common/types';

export interface Assignment extends BaseEntity, Targeted {
  title: string;
  description: string;
  instructions?: string;
  /** ISO date-time */
  dueDate: string;
  maxMarks: number;
  allowLateSubmissions: boolean;
  attachments: FileReference[];
  /** Set once the "deadline approaching" reminder has been sent. */
  reminderSentAt?: string;
}

export interface Submission extends BaseEntity {
  assignmentId: string;
  studentId: string;
  files: FileReference[];
  comment?: string;
  submittedAt: string;
  late: boolean;
  marks?: number;
  feedback?: string;
  evaluatedAt?: string;
}

/** Per-student status as defined in the requirements. */
export type SubmissionStatus = 'pending' | 'submitted' | 'late' | 'evaluated';
