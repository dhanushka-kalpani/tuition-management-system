import { Award, CalendarCheck, CalendarRange, ClipboardCheck, FileSpreadsheet, GraduationCap, Wallet, type LucideIcon } from 'lucide-react';
import type { ReportCatalogEntry, ReportType } from '@/types/api';

/** Filters a report type accepts. Must match the backend report builders. */
export type ReportFilter = 'student' | 'studentOptional' | 'exam' | 'dateRange' | 'month';

export interface ReportMeta {
  icon: LucideIcon;
  description: string;
  studentDescription?: string;
  filters: ReportFilter[];
}

export const REPORT_META: Record<ReportType, ReportMeta> = {
  'student-academic': {
    icon: GraduationCap,
    description: 'One student’s marks, progression, subject averages and rank.',
    studentDescription: 'Your marks, progress over time, subject averages and class rank.',
    filters: ['student'],
  },
  'class-performance': {
    icon: Award,
    description: 'Class averages, exam comparison, grade distribution and rankings.',
    filters: ['dateRange'],
  },
  'exam-results': {
    icon: ClipboardCheck,
    description: 'Full results, statistics and grade distribution for one exam.',
    filters: ['exam'],
  },
  attendance: {
    icon: CalendarCheck,
    description: 'Attendance rates by student, trend and low-attendance list. Pick a student for an individual report.',
    studentDescription: 'Your attendance records, monthly rates and summary.',
    filters: ['dateRange', 'studentOptional'],
  },
  'attendance-monthly': {
    icon: CalendarRange,
    description: 'Class attendance summary for a single month.',
    filters: ['month'],
  },
  payments: {
    icon: Wallet,
    description: 'Payments collected in a period, by month and method. Pick a student for their statement.',
    studentDescription: 'Your fee statement: fees, payments and balances.',
    filters: ['dateRange', 'studentOptional'],
  },
  'outstanding-payments': {
    icon: FileSpreadsheet,
    description: 'Every unpaid and overdue fee, grouped by student.',
    filters: [],
  },
};

export const CATEGORY_LABELS: Record<ReportCatalogEntry['category'], string> = {
  academic: 'Academic',
  attendance: 'Attendance',
  financial: 'Financial',
};
