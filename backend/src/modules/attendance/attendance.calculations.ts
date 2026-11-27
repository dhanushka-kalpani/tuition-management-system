import { percentage, sortByAsc } from '../../common/utils';
import type { AttendanceRecord, AttendanceSession, AttendanceStatus, AttendanceTally } from './attendance.types';

/** Pure attendance maths shared by the attendance API, dashboards and reports. */

export function tally(statuses: AttendanceStatus[]): AttendanceTally {
  const present = statuses.filter((s) => s === 'present').length;
  const late = statuses.filter((s) => s === 'late').length;
  const absent = statuses.filter((s) => s === 'absent').length;
  const total = statuses.length;
  return { total, present, absent, late, attendanceRate: percentage(present + late, total) };
}

/** A student's record in each session they were marked in (students who joined later are not penalised). */
export function recordsForStudent(sessions: AttendanceSession[], studentId: string) {
  return sortByAsc(sessions, (s) => s.date).flatMap((session) => {
    const record = session.records.find((r) => r.studentId === studentId);
    return record ? [{ sessionId: session.id, date: session.date, title: session.title, status: record.status, note: record.note }] : [];
  });
}

export function monthlyBreakdown(records: Array<{ date: string; status: AttendanceStatus }>) {
  const months = new Map<string, AttendanceStatus[]>();
  for (const record of records) {
    const month = record.date.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), record.status]);
  }
  return [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, statuses]) => ({ month, ...tally(statuses) }));
}

export function sessionTally(records: AttendanceRecord[]): AttendanceTally {
  return tally(records.map((r) => r.status));
}

/** Attendance rate per student across sessions, flagging those under the threshold. */
export function studentRates(sessions: AttendanceSession[], threshold: number) {
  const statusesByStudent = new Map<string, AttendanceStatus[]>();
  for (const session of sessions) {
    for (const record of session.records) {
      statusesByStudent.set(record.studentId, [...(statusesByStudent.get(record.studentId) ?? []), record.status]);
    }
  }
  return [...statusesByStudent.entries()].map(([studentId, statuses]) => {
    const result = tally(statuses);
    return { studentId, ...result, belowThreshold: result.attendanceRate < threshold };
  });
}
