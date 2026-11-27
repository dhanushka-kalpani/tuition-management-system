import {
  examStatistics,
  gradeFor,
  lowPerformers,
  overallStandings,
  rankMarks,
  studentPerformance,
} from '../src/modules/academics/academics.calculations';
import type { Exam, Mark } from '../src/modules/academics/academics.types';
import { isLate, submissionBlocker, submissionStatus } from '../src/modules/assignments/assignments.rules';
import type { Submission } from '../src/modules/assignments/assignments.types';
import { monthlyBreakdown, studentRates, tally } from '../src/modules/attendance/attendance.calculations';
import type { AttendanceSession } from '../src/modules/attendance/attendance.types';
import { accountTotals, chargeStatus, collectedByMonth, withBalances } from '../src/modules/payments/payments.calculations';
import type { Charge, Payment } from '../src/modules/payments/payments.types';
import { extractYouTubeId } from '../src/modules/resources/resources.service';

const stamp = { createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };
const exam = (id: string, examDate: string, subject = 'Maths', maxMarks = 100): Exam => ({
  id, title: `Exam ${id}`, subject, type: 'exam', examDate, maxMarks, ...stamp,
});
const mark = (examId: string, studentId: string, score: number | null): Mark => ({ id: `${examId}-${studentId}`, examId, studentId, score, ...stamp });

describe('Academic calculations', () => {
  it('computes exam statistics, ignoring absentees', () => {
    const stats = examStatistics(exam('e1', '2026-01-10', 'Maths', 50), [mark('e1', 'a', 40), mark('e1', 'b', 20), mark('e1', 'c', 15), mark('e1', 'd', null)], 40);
    expect(stats).toMatchObject({ attempted: 3, absent: 1, average: 25, highest: 40, lowest: 15, median: 20, passCount: 2 });
    expect(stats.averagePercentage).toBe(50);
    expect(stats.passRate).toBe(66.7);
    expect(stats.distribution.find((band) => band.label.startsWith('A'))?.count).toBe(1);
    expect(stats.distribution.reduce((sum, band) => sum + band.count, 0)).toBe(3);
  });

  it('returns empty statistics for an exam with no marks', () => {
    const stats = examStatistics(exam('e1', '2026-01-10'), [], 40);
    expect(stats).toMatchObject({ attempted: 0, average: 0, highest: null, lowest: null, median: null, passRate: 0 });
  });

  it('ranks ties with standard competition ranking', () => {
    const ranks = rankMarks([mark('e', 'a', 90), mark('e', 'b', 75), mark('e', 'c', 90), mark('e', 'd', 60), mark('e', 'x', null)], 100);
    expect(ranks.map((r) => [r.studentId, r.rank])).toEqual([['a', 1], ['c', 1], ['b', 3], ['d', 4]]);
  });

  it('assigns grades at band boundaries', () => {
    expect([100, 75, 74.9, 65, 55, 40, 39.9, 0].map(gradeFor)).toEqual(['A', 'A', 'B', 'B', 'C', 'S', 'F', 'F']);
  });

  it('builds a student progression with improvement, ranks and subject averages', () => {
    const exams = [exam('e1', '2026-01-10', 'Maths'), exam('e2', '2026-02-10', 'Science'), exam('e3', '2026-03-10', 'Maths', 50)];
    const marks = [
      mark('e1', 's', 60), mark('e1', 'o', 80),
      mark('e2', 's', 70), mark('e2', 'o', 50),
      mark('e3', 's', 45), mark('e3', 'o', 40),
    ];
    const result = studentPerformance('s', exams, marks);
    expect(result.progression.map((p) => p.percentage)).toEqual([60, 70, 90]);
    expect(result.progression.map((p) => p.rank)).toEqual([2, 1, 1]);
    expect(result.improvement).toBe(20);
    expect(result.best?.examId).toBe('e3');
    expect(result.subjects).toEqual([
      { subject: 'Maths', average: 75, exams: 2 },
      { subject: 'Science', average: 70, exams: 1 },
    ]);
    expect(result.overallAverage).toBe(73.33);
  });

  it('skips exams the student was not assessed in and handles absence', () => {
    const exams = [exam('e1', '2026-01-10'), exam('e2', '2026-02-10')];
    const result = studentPerformance('s', exams, [mark('e1', 's', null), mark('e2', 'o', 50)]);
    expect(result.progression).toHaveLength(1);
    expect(result.examsTaken).toBe(0);
    expect(result.improvement).toBeNull();
  });

  it('ranks students by overall average and flags low performers', () => {
    const exams = [exam('e1', '2026-01-10')];
    const marks = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => mark('e1', id, 90 - i * 12)); // 90,78,66,54,42,30
    const standings = overallStandings(exams, marks);
    expect(standings[0]).toMatchObject({ studentId: 'a', rank: 1 });
    const flagged = lowPerformers(standings, 40).map((s) => s.studentId);
    expect(flagged).toEqual(['f', 'd', 'e']);
  });
});

describe('Attendance calculations', () => {
  it('counts late arrivals as attended', () => {
    expect(tally(['present', 'late', 'absent', 'present'])).toEqual({ total: 4, present: 2, late: 1, absent: 1, attendanceRate: 75 });
    expect(tally([]).attendanceRate).toBe(0);
  });

  it('computes per-student rates and flags those below the threshold', () => {
    const sessions: AttendanceSession[] = [
      { id: '1', date: '2026-01-05', title: 'A', records: [{ studentId: 'x', status: 'present' }, { studentId: 'y', status: 'absent' }], ...stamp },
      { id: '2', date: '2026-01-12', title: 'B', records: [{ studentId: 'x', status: 'late' }, { studentId: 'y', status: 'absent' }], ...stamp },
      { id: '3', date: '2026-02-02', title: 'C', records: [{ studentId: 'x', status: 'absent' }, { studentId: 'y', status: 'present' }], ...stamp },
    ];
    const rates = Object.fromEntries(studentRates(sessions, 75).map((r) => [r.studentId, r]));
    expect(rates.x).toMatchObject({ attendanceRate: 66.7, belowThreshold: true });
    expect(rates.y).toMatchObject({ attendanceRate: 33.3, absent: 2 });
  });

  it('groups records by month', () => {
    const months = monthlyBreakdown([
      { date: '2026-01-05', status: 'present' },
      { date: '2026-01-12', status: 'absent' },
      { date: '2026-02-02', status: 'late' },
    ]);
    expect(months).toEqual([
      { month: '2026-01', total: 2, present: 1, absent: 1, late: 0, attendanceRate: 50 },
      { month: '2026-02', total: 1, present: 0, absent: 0, late: 1, attendanceRate: 100 },
    ]);
  });
});

describe('Payment calculations', () => {
  const today = '2026-03-15';

  it('derives status from balance and due date', () => {
    expect(chargeStatus(1000, 1000, '2026-03-01', today)).toBe('paid');
    expect(chargeStatus(1000, 1200, '2026-03-01', today)).toBe('paid');
    expect(chargeStatus(1000, 400, '2026-03-01', today)).toBe('overdue');
    expect(chargeStatus(1000, 400, '2026-03-20', today)).toBe('partially-paid');
    expect(chargeStatus(1000, 0, '2026-03-15', today)).toBe('pending');
    expect(chargeStatus(1000, 0, '2026-03-14', today)).toBe('overdue');
  });

  it('avoids floating point drift when summing payments', () => {
    const charge: Charge = { id: 'c', studentId: 's', description: 'Fee', amount: 0.3, dueDate: '2026-04-01', ...stamp };
    const payments: Payment[] = [0.1, 0.2].map((amount, i) => ({ id: `p${i}`, studentId: 's', chargeId: 'c', amount, paidOn: today, method: 'cash', ...stamp }));
    const [result] = withBalances([charge], payments, today);
    expect(result).toMatchObject({ paid: 0.3, balance: 0, status: 'paid' });
  });

  it('totals an account', () => {
    const charges: Charge[] = [
      { id: 'a', studentId: 's', description: 'Jan', amount: 3000, dueDate: '2026-01-10', ...stamp },
      { id: 'b', studentId: 's', description: 'Feb', amount: 3000, dueDate: '2026-02-10', ...stamp },
      { id: 'c', studentId: 's', description: 'Apr', amount: 3000, dueDate: '2026-04-10', ...stamp },
    ];
    const payments: Payment[] = [
      { id: 'p1', studentId: 's', chargeId: 'a', amount: 3000, paidOn: '2026-01-05', method: 'cash', ...stamp },
      { id: 'p2', studentId: 's', chargeId: 'b', amount: 1000, paidOn: '2026-02-05', method: 'card', ...stamp },
    ];
    expect(accountTotals(withBalances(charges, payments, today))).toEqual({ totalCharged: 9000, totalPaid: 4000, outstanding: 5000, overdue: 2000 });
  });

  it('buckets collections into the trailing months', () => {
    const payments = [{ amount: 500, paidOn: '2026-03-02' }, { amount: 250, paidOn: '2026-03-20' }, { amount: 100, paidOn: '2025-12-31' }] as Payment[];
    const months = collectedByMonth(payments, today, 4);
    expect(months).toEqual([
      { month: '2025-12', amount: 100 },
      { month: '2026-01', amount: 0 },
      { month: '2026-02', amount: 0 },
      { month: '2026-03', amount: 750 },
    ]);
  });
});

describe('Assignment rules', () => {
  const base: Submission = { id: 's', assignmentId: 'a', studentId: 'x', files: [], submittedAt: '2026-01-01T00:00:00Z', late: false, ...stamp };

  it('maps submissions to the four statuses', () => {
    expect(submissionStatus(undefined)).toBe('pending');
    expect(submissionStatus(base)).toBe('submitted');
    expect(submissionStatus({ ...base, late: true })).toBe('late');
    expect(submissionStatus({ ...base, late: true, evaluatedAt: '2026-01-02T00:00:00Z' })).toBe('evaluated');
  });

  it('detects late submissions to the millisecond', () => {
    expect(isLate('2026-01-01T10:00:00.001Z', '2026-01-01T10:00:00Z')).toBe(true);
    expect(isLate('2026-01-01T10:00:00Z', '2026-01-01T10:00:00Z')).toBe(false);
  });

  it('blocks resubmission after evaluation and late work when not allowed', () => {
    const now = new Date('2026-02-01T00:00:00Z');
    expect(submissionBlocker({ dueDate: '2026-03-01T00:00:00Z', allowLateSubmissions: false }, undefined, now)).toBeNull();
    expect(submissionBlocker({ dueDate: '2026-01-01T00:00:00Z', allowLateSubmissions: false }, undefined, now)).toMatch(/deadline/);
    expect(submissionBlocker({ dueDate: '2026-01-01T00:00:00Z', allowLateSubmissions: true }, undefined, now)).toBeNull();
    expect(submissionBlocker({ dueDate: '2026-03-01T00:00:00Z', allowLateSubmissions: true }, { ...base, evaluatedAt: 'x' }, now)).toMatch(/evaluated/);
  });
});

describe('YouTube URL parsing', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtube.com/watch?feature=share&v=dQw4w9WgXcQ&t=10', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?si=abc', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://example.com/watch?v=dQw4w9WgXcQ', null],
    ['https://www.youtube.com/watch?v=short', null],
  ])('%s → %s', (url, expected) => {
    expect(extractYouTubeId(url)).toBe(expected);
  });
});
