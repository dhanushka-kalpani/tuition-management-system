import { badRequest, notFound } from '../../common/errors';
import { inDateRange, newId, nowIso, percentage, sortByAsc, sortByDesc } from '../../common/utils';
import type { Repository } from '../../storage/storage.types';
import type { SettingsService } from '../settings/settings.service';
import type { StudentDirectory } from '../students/students.types';
import { monthlyBreakdown, recordsForStudent, sessionTally, studentRates, tally } from './attendance.calculations';
import type { CreateSessionInput, DateRange, UpdateSessionInput } from './attendance.schemas';
import type { AttendanceRecord, AttendanceSession } from './attendance.types';

/** Attendance sessions, per-student history and attendance analytics. */
export class AttendanceService {
  constructor(
    private readonly sessions: Repository<AttendanceSession>,
    private readonly students: StudentDirectory,
    private readonly settings: SettingsService,
  ) {}

  async sessionsInRange(range: DateRange = {}): Promise<AttendanceSession[]> {
    return this.sessions.findMany((session) => inDateRange(session.date, range.from, range.to));
  }

  async listSessions(range: DateRange = {}) {
    const sessions = await this.sessionsInRange(range);
    return sortByDesc(sessions, (s) => s.date).map(({ records, ...session }) => ({ ...session, ...sessionTally(records) }));
  }

  async getSession(id: string) {
    const session = await this.sessions.findById(id);
    if (!session) throw notFound('Attendance session');
    const names = await this.students.nameMap();
    return {
      ...session,
      records: session.records.map((record) => ({ ...record, fullName: names.get(record.studentId) ?? 'Unknown student' })),
      summary: sessionTally(session.records),
    };
  }

  async createSession(input: CreateSessionInput): Promise<AttendanceSession> {
    await this.assertKnownStudents(input.records);
    const now = nowIso();
    return this.sessions.insert({ ...input, records: dedupe(input.records), id: newId(), createdAt: now, updatedAt: now });
  }

  async updateSession(id: string, input: UpdateSessionInput): Promise<AttendanceSession> {
    if (!(await this.sessions.findById(id))) throw notFound('Attendance session');
    return this.sessions.update(id, { ...input, updatedAt: nowIso() });
  }

  /** Upserts individual records; students not included keep their existing status. */
  async saveRecords(id: string, records: AttendanceRecord[]): Promise<AttendanceSession> {
    await this.assertKnownStudents(records);
    return this.sessions.update(id, (session) => {
      const byStudent = new Map(session.records.map((r) => [r.studentId, r]));
      for (const record of records) byStudent.set(record.studentId, record);
      return { ...session, records: [...byStudent.values()], updatedAt: nowIso() };
    });
  }

  async removeRecord(id: string, studentId: string): Promise<AttendanceSession> {
    return this.sessions.update(id, (session) => ({
      ...session,
      records: session.records.filter((r) => r.studentId !== studentId),
      updatedAt: nowIso(),
    }));
  }

  async deleteSession(id: string): Promise<void> {
    if (!(await this.sessions.delete(id))) throw notFound('Attendance session');
  }

  /** Class-wide summary: overall rate, per-student rates, low-attendance list and daily trend. */
  async summary(range: DateRange = {}) {
    const [sessions, students, { lowAttendanceThreshold }] = await Promise.all([
      this.sessionsInRange(range),
      this.students.listAll(),
      this.settings.get(),
    ]);
    const studentInfo = new Map(students.map((s) => [s.id, s]));
    const rates = studentRates(sessions, lowAttendanceThreshold)
      .filter((rate) => studentInfo.has(rate.studentId))
      .map((rate) => ({
        ...rate,
        fullName: studentInfo.get(rate.studentId)!.fullName,
        studentCode: studentInfo.get(rate.studentId)!.studentCode,
        status: studentInfo.get(rate.studentId)!.status,
      }));
    const overall = tally(sessions.flatMap((s) => s.records.map((r) => r.status)));

    return {
      totalSessions: sessions.length,
      overall,
      threshold: lowAttendanceThreshold,
      students: sortByAsc(rates, (r) => r.studentCode),
      lowAttendance: sortByAsc(rates.filter((r) => r.belowThreshold && r.status === 'active'), (r) => r.attendanceRate),
      trend: sortByAsc(sessions, (s) => s.date).map((s) => ({ date: s.date, title: s.title, ...sessionTally(s.records) })),
      monthly: monthlyBreakdown(sessions.flatMap((s) => s.records.map((r) => ({ date: s.date, status: r.status })))),
    };
  }

  /** One student's full attendance history (also used by the student portal). */
  async studentAttendance(studentId: string, range: DateRange = {}) {
    const student = await this.students.getById(studentId);
    const records = recordsForStudent(await this.sessionsInRange(range), studentId);
    const { lowAttendanceThreshold } = await this.settings.get();
    const summary = tally(records.map((r) => r.status));
    return {
      student: { id: student.id, fullName: student.fullName, studentCode: student.studentCode },
      summary: { ...summary, belowThreshold: summary.total > 0 && summary.attendanceRate < lowAttendanceThreshold },
      threshold: lowAttendanceThreshold,
      records: [...records].reverse(),
      monthly: monthlyBreakdown(records),
    };
  }

  /** Attendance rate (late counts as attended) across sessions in the range – for dashboards. */
  async overallRate(range: DateRange = {}): Promise<number> {
    const sessions = await this.sessionsInRange(range);
    const statuses = sessions.flatMap((s) => s.records.map((r) => r.status));
    return percentage(statuses.filter((s) => s !== 'absent').length, statuses.length);
  }

  countSessions(): Promise<number> {
    return this.sessions.count();
  }

  private async assertKnownStudents(records: AttendanceRecord[]): Promise<void> {
    if (records.length === 0) return;
    const known = new Set((await this.students.listAll()).map((s) => s.id));
    const unknown = records.find((r) => !known.has(r.studentId));
    if (unknown) throw badRequest(`Unknown student: ${unknown.studentId}`);
  }
}

/** Keeps the last record per student if the same student appears twice. */
function dedupe(records: AttendanceRecord[]): AttendanceRecord[] {
  return [...new Map(records.map((r) => [r.studentId, r])).values()];
}
