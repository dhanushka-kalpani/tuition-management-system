import { useQuery } from '@tanstack/react-query';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { AttendanceSessionDetail, AttendanceSessionSummary, AttendanceStatus, AttendanceSummary, StudentAttendance } from '@/types/api';

/** API hooks for the attendance feature. */

export interface DateRange {
  from?: string;
  to?: string;
}

export interface RecordInput {
  studentId: string;
  status: AttendanceStatus;
  note?: string;
}

const clean = (range: DateRange) => ({ from: range.from || undefined, to: range.to || undefined });

export const useAttendanceSessions = (range: DateRange) =>
  useQuery({ queryKey: queryKeys.attendanceSessions(clean(range)), queryFn: () => api.get<AttendanceSessionSummary[]>('/attendance/sessions', clean(range)) });

export const useAttendanceSession = (id: string) =>
  useQuery({ queryKey: queryKeys.attendanceSession(id), queryFn: () => api.get<AttendanceSessionDetail>(`/attendance/sessions/${id}`), enabled: Boolean(id) });

export const useAttendanceSummary = (range: DateRange) =>
  useQuery({ queryKey: queryKeys.attendanceSummary(clean(range)), queryFn: () => api.get<AttendanceSummary>('/attendance/summary', clean(range)) });

export const useStudentAttendance = (studentId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.studentAttendance(studentId ?? ''),
    queryFn: () => api.get<StudentAttendance>(`/attendance/students/${studentId}`),
    enabled: Boolean(studentId),
  });

/** Colour tokens per status, shared by the calendar, buttons and charts. */
export const STATUS_STYLES: Record<AttendanceStatus, { label: string; dot: string; soft: string; active: string }> = {
  present: { label: 'Present', dot: 'bg-success', soft: 'bg-success/15 text-success', active: 'bg-success text-success-foreground' },
  late: { label: 'Late', dot: 'bg-warning', soft: 'bg-warning/20 text-warning-foreground dark:text-warning', active: 'bg-warning text-warning-foreground' },
  absent: { label: 'Absent', dot: 'bg-destructive', soft: 'bg-destructive/15 text-destructive', active: 'bg-destructive text-destructive-foreground' },
};
