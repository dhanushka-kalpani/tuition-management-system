import type { BaseEntity } from '../../common/types';

export type ExamType = 'exam' | 'quiz' | 'test' | 'assessment';

export interface Exam extends BaseEntity {
  title: string;
  subject: string;
  type: ExamType;
  /** YYYY-MM-DD */
  examDate: string;
  maxMarks: number;
  description?: string;
}

export interface Mark extends BaseEntity {
  examId: string;
  studentId: string;
  /** null = recorded as absent for this exam. */
  score: number | null;
  remarks?: string;
}

export interface GradeBand {
  label: string;
  min: number;
  count: number;
}

export interface ExamStatistics {
  examId: string;
  attempted: number;
  absent: number;
  average: number;
  averagePercentage: number;
  highest: number | null;
  lowest: number | null;
  median: number | null;
  passCount: number;
  passRate: number;
  distribution: GradeBand[];
}

export interface RankedMark {
  studentId: string;
  score: number;
  percentage: number;
  rank: number;
}
