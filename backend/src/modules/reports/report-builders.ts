import { badRequest } from '../../common/errors';
import { toDateKey } from '../../common/utils';
import type { AcademicService } from '../academics/academics.service';
import type { AttendanceService } from '../attendance/attendance.service';
import type { PaymentService } from '../payments/payments.service';
import type { SettingsService } from '../settings/settings.service';
import type { StudentDirectory } from '../students/students.types';
import type { ReportCategory, ReportDocument } from './report.types';

export interface ReportFilters {
  from?: string;
  to?: string;
  studentId?: string;
  examId?: string;
  /** YYYY-MM for monthly reports */
  month?: string;
}

export const REPORT_TYPES = {
  'student-academic': { label: 'Student academic report', category: 'academic', studentAccess: true },
  'class-performance': { label: 'Class performance report', category: 'academic', studentAccess: false },
  'exam-results': { label: 'Examination results report', category: 'academic', studentAccess: false },
  attendance: { label: 'Attendance report', category: 'attendance', studentAccess: true },
  'attendance-monthly': { label: 'Monthly attendance summary', category: 'attendance', studentAccess: false },
  payments: { label: 'Payment report', category: 'financial', studentAccess: true },
  'outstanding-payments': { label: 'Outstanding payments report', category: 'financial', studentAccess: false },
} as const satisfies Record<string, { label: string; category: ReportCategory; studentAccess: boolean }>;

export type ReportType = keyof typeof REPORT_TYPES;

const pct = (value: number | null | undefined) => (value === null || value === undefined ? '—' : `${value}%`);
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function describeRange(from?: string, to?: string): string | undefined {
  if (from && to) return `Period: ${from} to ${to}`;
  if (from) return `From ${from}`;
  if (to) return `Up to ${to}`;
  return undefined;
}

/**
 * Builds the data for each report type from the owning modules' services.
 * Builders never format files – they return a ReportDocument.
 */
export class ReportBuilder {
  constructor(
    private readonly academics: AcademicService,
    private readonly attendance: AttendanceService,
    private readonly payments: PaymentService,
    private readonly students: StudentDirectory,
    private readonly settings: SettingsService,
  ) {}

  async build(type: ReportType, filters: ReportFilters): Promise<ReportDocument> {
    switch (type) {
      case 'student-academic':
        return this.studentAcademic(required(filters.studentId, 'studentId'));
      case 'class-performance':
        return this.classPerformance(filters);
      case 'exam-results':
        return this.examResults(required(filters.examId, 'examId'));
      case 'attendance':
        return filters.studentId ? this.studentAttendance(filters.studentId, filters) : this.classAttendance(filters);
      case 'attendance-monthly':
        return this.monthlyAttendance(filters.month ?? toDateKey(new Date()).slice(0, 7));
      case 'payments':
        return filters.studentId ? this.studentStatement(filters.studentId) : this.paymentsCollected(filters);
      case 'outstanding-payments':
        return this.outstandingPayments();
    }
  }

  private async base(category: ReportCategory, title: string, fileBaseName: string, subtitle?: string) {
    const { className } = await this.settings.get();
    return { title, subtitle, className, category, fileBaseName, generatedAt: new Date().toISOString() };
  }

  // ------------------------------------------------------------------ academic

  private async studentAcademic(studentId: string): Promise<ReportDocument> {
    const student = await this.students.getById(studentId);
    const [performance, attendance] = await Promise.all([
      this.academics.studentPerformance(studentId),
      this.attendance.studentAttendance(studentId),
    ]);
    const attempted = performance.progression.filter((p) => p.percentage !== null);

    return {
      ...(await this.base('academic', 'Student Academic Report', `academic-report-${student.studentCode}`, `${student.fullName} (${student.studentCode})`)),
      summary: [
        { label: 'Overall average', value: pct(performance.overallAverage) },
        { label: 'Exams taken', value: String(performance.examsTaken) },
        { label: 'Class rank', value: performance.overallRank ? `${performance.overallRank} of ${performance.rankedStudents}` : '—' },
        { label: 'Best result', value: performance.best ? `${performance.best.title} (${pct(performance.best.percentage)})` : '—' },
        { label: 'Latest change', value: performance.improvement === null ? '—' : `${performance.improvement > 0 ? '+' : ''}${performance.improvement} pts` },
        { label: 'Attendance', value: pct(attendance.summary.attendanceRate) },
      ],
      charts: [
        {
          title: 'Marks progression',
          type: 'line',
          labels: attempted.map((p) => p.title),
          series: [
            { name: 'Student %', values: attempted.map((p) => p.percentage as number) },
            { name: 'Class average %', values: attempted.map((p) => p.classAverage) },
          ],
          maxValue: 100,
        },
        {
          title: 'Subject-wise performance',
          type: 'bar',
          labels: performance.subjects.map((s) => s.subject),
          series: [{ name: 'Average %', values: performance.subjects.map((s) => s.average) }],
          maxValue: 100,
        },
      ],
      tables: [
        {
          title: 'Examination history',
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'exam', label: 'Examination', width: 2.2 },
            { key: 'subject', label: 'Subject', width: 1.3 },
            { key: 'score', label: 'Score', align: 'right' },
            { key: 'percentage', label: '%', align: 'right', format: 'percent' },
            { key: 'grade', label: 'Grade', align: 'right' },
            { key: 'rank', label: 'Rank', align: 'right' },
            { key: 'classAverage', label: 'Class avg %', align: 'right', format: 'percent' },
          ],
          rows: [...performance.progression].reverse().map((p) => ({
            date: p.examDate,
            exam: p.title,
            subject: p.subject,
            score: p.score === null ? 'Absent' : `${p.score}/${p.maxMarks}`,
            percentage: p.percentage,
            grade: p.grade,
            rank: p.rank ? `${p.rank}/${p.rankedStudents}` : null,
            classAverage: p.classAverage,
          })),
        },
      ],
    };
  }

  private async classPerformance(filters: ReportFilters): Promise<ReportDocument> {
    const overview = await this.academics.classOverview({ from: filters.from, to: filters.to });
    return {
      ...(await this.base('academic', 'Class Performance Report', 'class-performance-report', describeRange(filters.from, filters.to))),
      summary: [
        { label: 'Examinations', value: String(overview.totalExams) },
        { label: 'Class average', value: pct(overview.overallAverage) },
        { label: 'Pass mark', value: pct(overview.passMark) },
        { label: 'Students ranked', value: String(overview.rankings.length) },
        { label: 'Top performer', value: overview.topPerformers[0]?.fullName ?? '—' },
        { label: 'Need attention', value: String(overview.needsAttention.length) },
      ],
      charts: [
        {
          title: 'Examination comparison',
          type: 'bar',
          labels: overview.examComparison.map((e) => e.title),
          series: [
            { name: 'Average %', values: overview.examComparison.map((e) => e.averagePercentage) },
            { name: 'Highest %', values: overview.examComparison.map((e) => e.highestPercentage ?? 0) },
          ],
          maxValue: 100,
        },
        {
          title: 'Performance distribution',
          type: 'bar',
          labels: overview.distribution.map((d) => d.label),
          series: [{ name: 'Results', values: overview.distribution.map((d) => d.count) }],
        },
      ],
      tables: [
        {
          title: 'Student ranking',
          columns: [
            { key: 'rank', label: 'Rank', align: 'right', width: 0.6 },
            { key: 'code', label: 'Student ID' },
            { key: 'name', label: 'Name', width: 2.2 },
            { key: 'average', label: 'Average %', align: 'right', format: 'percent' },
            { key: 'exams', label: 'Exams', align: 'right', width: 0.7 },
          ],
          rows: overview.rankings.map((r) => ({ rank: r.rank, code: r.studentCode ?? '', name: r.fullName ?? '', average: r.average, exams: r.examsTaken })),
        },
        {
          title: 'Examination summary',
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'exam', label: 'Examination', width: 2 },
            { key: 'subject', label: 'Subject', width: 1.3 },
            { key: 'average', label: 'Avg %', align: 'right', format: 'percent' },
            { key: 'highest', label: 'High %', align: 'right', format: 'percent' },
            { key: 'lowest', label: 'Low %', align: 'right', format: 'percent' },
            { key: 'passRate', label: 'Pass rate', align: 'right', format: 'percent' },
          ],
          rows: overview.examComparison.map((e) => ({
            date: e.examDate,
            exam: e.title,
            subject: e.subject,
            average: e.averagePercentage,
            highest: e.highestPercentage,
            lowest: e.lowestPercentage,
            passRate: e.passRate,
          })),
        },
      ],
    };
  }

  private async examResults(examId: string): Promise<ReportDocument> {
    const { exam, statistics, results } = await this.academics.examResults(examId);
    const recorded = results.filter((r) => r.recorded);
    return {
      ...(await this.base('academic', 'Examination Results', `exam-results-${slug(exam.title)}`, `${exam.title} • ${exam.subject} • ${exam.examDate}`)),
      summary: [
        { label: 'Maximum marks', value: String(exam.maxMarks) },
        { label: 'Attempted', value: `${statistics.attempted} (${statistics.absent} absent)` },
        { label: 'Average', value: `${statistics.average} (${statistics.averagePercentage}%)` },
        { label: 'Highest', value: statistics.highest === null ? '—' : String(statistics.highest) },
        { label: 'Lowest', value: statistics.lowest === null ? '—' : String(statistics.lowest) },
        { label: 'Pass rate', value: pct(statistics.passRate) },
      ],
      charts: [
        {
          title: 'Grade distribution',
          type: 'bar',
          labels: statistics.distribution.map((d) => d.label),
          series: [{ name: 'Students', values: statistics.distribution.map((d) => d.count) }],
        },
      ],
      tables: [
        {
          title: 'Results',
          columns: [
            { key: 'rank', label: 'Rank', align: 'right', width: 0.6 },
            { key: 'code', label: 'Student ID' },
            { key: 'name', label: 'Name', width: 2.2 },
            { key: 'score', label: 'Score', align: 'right', format: 'number' },
            { key: 'percentage', label: '%', align: 'right', format: 'percent' },
            { key: 'grade', label: 'Grade', align: 'right', width: 0.6 },
            { key: 'remarks', label: 'Remarks', width: 1.6 },
          ],
          rows: [...recorded]
            .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity))
            .map((r) => ({
              rank: r.rank,
              code: r.studentCode,
              name: r.fullName,
              score: r.score === null ? 'Absent' : r.score,
              percentage: r.percentage,
              grade: r.grade,
              remarks: r.remarks ?? null,
            })),
        },
      ],
    };
  }

  // ------------------------------------------------------------------ attendance

  private async classAttendance(filters: ReportFilters, title = 'Attendance Report', fileBaseName = 'attendance-report'): Promise<ReportDocument> {
    const summary = await this.attendance.summary({ from: filters.from, to: filters.to });
    return {
      ...(await this.base('attendance', title, fileBaseName, describeRange(filters.from, filters.to))),
      summary: [
        { label: 'Sessions', value: String(summary.totalSessions) },
        { label: 'Overall attendance', value: pct(summary.overall.attendanceRate) },
        { label: 'Present', value: String(summary.overall.present) },
        { label: 'Late', value: String(summary.overall.late) },
        { label: 'Absent', value: String(summary.overall.absent) },
        { label: `Below ${summary.threshold}%`, value: String(summary.lowAttendance.length) },
      ],
      charts: [
        {
          title: 'Attendance trend by session',
          type: 'line',
          labels: summary.trend.map((t) => t.date),
          series: [{ name: 'Attendance %', values: summary.trend.map((t) => t.attendanceRate) }],
          maxValue: 100,
        },
      ],
      tables: [
        {
          title: 'Attendance by student',
          columns: [
            { key: 'code', label: 'Student ID' },
            { key: 'name', label: 'Name', width: 2.2 },
            { key: 'sessions', label: 'Sessions', align: 'right' },
            { key: 'present', label: 'Present', align: 'right' },
            { key: 'late', label: 'Late', align: 'right' },
            { key: 'absent', label: 'Absent', align: 'right' },
            { key: 'rate', label: 'Rate %', align: 'right', format: 'percent' },
          ],
          rows: summary.students.map((s) => ({
            code: s.studentCode,
            name: s.fullName,
            sessions: s.total,
            present: s.present,
            late: s.late,
            absent: s.absent,
            rate: s.attendanceRate,
          })),
        },
        {
          title: `Students below ${summary.threshold}% attendance`,
          columns: [
            { key: 'code', label: 'Student ID' },
            { key: 'name', label: 'Name', width: 2.2 },
            { key: 'absent', label: 'Absences', align: 'right' },
            { key: 'rate', label: 'Rate %', align: 'right', format: 'percent' },
          ],
          rows: summary.lowAttendance.map((s) => ({ code: s.studentCode, name: s.fullName, absent: s.absent, rate: s.attendanceRate })),
          emptyMessage: 'No students are below the attendance threshold.',
        },
      ],
    };
  }

  private async monthlyAttendance(month: string): Promise<ReportDocument> {
    if (!/^\d{4}-\d{2}$/.test(month)) throw badRequest('month must be YYYY-MM');
    const [year, monthIndex] = month.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();
    const label = new Date(Date.UTC(year, monthIndex - 1, 1)).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    return this.classAttendance(
      { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, '0')}` },
      `Monthly Attendance Summary – ${label}`,
      `attendance-${month}`,
    );
  }

  private async studentAttendance(studentId: string, filters: ReportFilters): Promise<ReportDocument> {
    const data = await this.attendance.studentAttendance(studentId, { from: filters.from, to: filters.to });
    const range = describeRange(filters.from, filters.to);
    return {
      ...(await this.base(
        'attendance',
        'Student Attendance Report',
        `attendance-${data.student.studentCode}`,
        [`${data.student.fullName} (${data.student.studentCode})`, range].filter(Boolean).join(' • '),
      )),
      summary: [
        { label: 'Attendance rate', value: pct(data.summary.attendanceRate) },
        { label: 'Sessions', value: String(data.summary.total) },
        { label: 'Present', value: String(data.summary.present) },
        { label: 'Late', value: String(data.summary.late) },
        { label: 'Absent', value: String(data.summary.absent) },
        { label: 'Status', value: data.summary.belowThreshold ? `Below ${data.threshold}%` : 'Good standing' },
      ],
      charts: [
        {
          title: 'Monthly attendance',
          type: 'bar',
          labels: data.monthly.map((m) => m.month),
          series: [{ name: 'Attendance %', values: data.monthly.map((m) => m.attendanceRate) }],
          maxValue: 100,
        },
      ],
      tables: [
        {
          title: 'Attendance records',
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'session', label: 'Session', width: 2.4 },
            { key: 'status', label: 'Status' },
            { key: 'note', label: 'Note', width: 1.6 },
          ],
          rows: data.records.map((r) => ({ date: r.date, session: r.title, status: capitalise(r.status), note: r.note ?? null })),
        },
      ],
    };
  }

  // ------------------------------------------------------------------ payments

  private async studentStatement(studentId: string): Promise<ReportDocument> {
    const [account, { currency }] = await Promise.all([this.payments.studentAccount(studentId), this.settings.get()]);
    const money = (value: number) => `${currency} ${value.toFixed(2)}`;
    return {
      ...(await this.base('financial', 'Student Payment Statement', `payments-${account.student.studentCode}`, `${account.student.fullName} (${account.student.studentCode})`)),
      summary: [
        { label: 'Total charged', value: money(account.totals.totalCharged) },
        { label: 'Total paid', value: money(account.totals.totalPaid) },
        { label: 'Outstanding', value: money(account.totals.outstanding) },
        { label: 'Overdue', value: money(account.totals.overdue) },
        { label: 'Next due', value: account.nextDue ? `${account.nextDue.dueDate} (${money(account.nextDue.balance)})` : '—' },
      ],
      charts: [],
      tables: [
        {
          title: 'Fees',
          columns: [
            { key: 'description', label: 'Description', width: 2.2 },
            { key: 'dueDate', label: 'Due date' },
            { key: 'amount', label: 'Amount', align: 'right', format: 'currency' },
            { key: 'paid', label: 'Paid', align: 'right', format: 'currency' },
            { key: 'balance', label: 'Balance', align: 'right', format: 'currency' },
            { key: 'status', label: 'Status' },
          ],
          rows: account.charges.map((c) => ({
            description: c.description,
            dueDate: c.dueDate,
            amount: c.amount,
            paid: c.paid,
            balance: c.balance,
            status: statusLabel(c.status),
          })),
        },
        {
          title: 'Payments',
          columns: [
            { key: 'paidOn', label: 'Date' },
            { key: 'description', label: 'For', width: 2.2 },
            { key: 'method', label: 'Method' },
            { key: 'reference', label: 'Reference' },
            { key: 'amount', label: 'Amount', align: 'right', format: 'currency' },
          ],
          rows: account.payments.map((p) => ({
            paidOn: p.paidOn,
            description: p.chargeDescription,
            method: methodLabel(p.method),
            reference: p.reference ?? null,
            amount: p.amount,
          })),
        },
      ],
    };
  }

  private async paymentsCollected(filters: ReportFilters): Promise<ReportDocument> {
    const [payments, summary] = await Promise.all([
      this.payments.listPayments({ from: filters.from, to: filters.to }),
      this.payments.summary({ from: filters.from, to: filters.to }),
    ]);
    const money = (value: number) => `${summary.currency} ${value.toFixed(2)}`;
    return {
      ...(await this.base('financial', 'Payment Report', 'payment-report', describeRange(filters.from, filters.to))),
      summary: [
        { label: 'Collected in period', value: money(summary.totalCollected) },
        { label: 'Payments recorded', value: String(payments.length) },
        { label: 'Outstanding (all time)', value: money(summary.outstanding) },
        { label: 'Overdue (all time)', value: money(summary.overdue) },
      ],
      charts: [
        {
          title: 'Collections by month',
          type: 'bar',
          labels: summary.collectedByMonth.map((m) => m.month),
          series: [{ name: `Collected (${summary.currency})`, values: summary.collectedByMonth.map((m) => m.amount) }],
        },
        {
          title: 'Collections by payment method',
          type: 'bar',
          labels: summary.byMethod.map((m) => methodLabel(m.method)),
          series: [{ name: `Amount (${summary.currency})`, values: summary.byMethod.map((m) => m.amount) }],
        },
      ],
      tables: [
        {
          title: 'Payments',
          columns: [
            { key: 'paidOn', label: 'Date' },
            { key: 'student', label: 'Student', width: 1.8 },
            { key: 'description', label: 'For', width: 2 },
            { key: 'method', label: 'Method' },
            { key: 'reference', label: 'Reference' },
            { key: 'amount', label: 'Amount', align: 'right', format: 'currency' },
          ],
          rows: payments.map((p) => ({
            paidOn: p.paidOn,
            student: p.studentName,
            description: p.chargeDescription,
            method: methodLabel(p.method),
            reference: p.reference ?? null,
            amount: p.amount,
          })),
        },
      ],
    };
  }

  private async outstandingPayments(): Promise<ReportDocument> {
    const [summary, unpaid] = await Promise.all([
      this.payments.summary(),
      this.payments.listCharges().then((charges) => charges.filter((c) => c.balance > 0)),
    ]);
    const money = (value: number) => `${summary.currency} ${value.toFixed(2)}`;
    return {
      ...(await this.base('financial', 'Outstanding Payments Report', 'outstanding-payments')),
      summary: [
        { label: 'Total outstanding', value: money(summary.outstanding) },
        { label: 'Overdue', value: money(summary.overdue) },
        { label: 'Students owing', value: String(summary.studentsWithOutstanding.length) },
        { label: 'Overdue fees', value: String(summary.statusCounts.overdue) },
      ],
      charts: [],
      tables: [
        {
          title: 'Outstanding by student',
          columns: [
            { key: 'code', label: 'Student ID' },
            { key: 'name', label: 'Name', width: 2.2 },
            { key: 'charges', label: 'Unpaid fees', align: 'right' },
            { key: 'outstanding', label: 'Outstanding', align: 'right', format: 'currency' },
            { key: 'overdue', label: 'Overdue', align: 'right', format: 'currency' },
          ],
          rows: summary.studentsWithOutstanding.map((s) => ({
            code: s.studentCode,
            name: s.fullName,
            charges: s.charges,
            outstanding: s.outstanding,
            overdue: s.overdue,
          })),
          emptyMessage: 'No outstanding payments.',
        },
        {
          title: 'Unpaid fees',
          columns: [
            { key: 'student', label: 'Student', width: 1.8 },
            { key: 'description', label: 'Description', width: 2 },
            { key: 'dueDate', label: 'Due date' },
            { key: 'balance', label: 'Balance', align: 'right', format: 'currency' },
            { key: 'status', label: 'Status' },
          ],
          rows: unpaid.map((c) => ({ student: c.studentName, description: c.description, dueDate: c.dueDate, balance: c.balance, status: statusLabel(c.status) })),
        },
      ],
    };
  }
}

function required(value: string | undefined, name: string): string {
  if (!value) throw badRequest(`"${name}" is required for this report`);
  return value;
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const statusLabel = (status: string) => capitalise(status.replace('-', ' '));
const methodLabel = (method: string) => capitalise(method.replace('-', ' '));
