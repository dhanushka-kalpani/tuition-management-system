import { toDateKey } from '../../common/utils';
import { TEACHER_USER_ID } from '../../common/types';
import type { AcademicService } from '../academics/academics.service';
import type { AssignmentService } from '../assignments/assignments.service';
import type { AttendanceService } from '../attendance/attendance.service';
import type { MessagingService } from '../messaging/messaging.service';
import type { NotificationService } from '../notifications/notifications.service';
import type { PaymentService } from '../payments/payments.service';
import type { ResourceService } from '../resources/resources.service';
import type { SchedulingService } from '../scheduling/scheduling.service';
import type { StudentDirectory } from '../students/students.types';

const DAY_MS = 86400000;

/**
 * Read-only aggregation of other modules' public services for the two
 * dashboards. It owns no data, so it adds no coupling between modules.
 */
export class DashboardService {
  constructor(
    private readonly students: StudentDirectory,
    private readonly academics: AcademicService,
    private readonly attendance: AttendanceService,
    private readonly assignments: AssignmentService,
    private readonly scheduling: SchedulingService,
    private readonly payments: PaymentService,
    private readonly resources: ResourceService,
    private readonly notifications: NotificationService,
    private readonly messaging: MessagingService,
  ) {}

  async teacher(now = new Date()) {
    const last30 = { from: toDateKey(new Date(now.getTime() - 30 * DAY_MS)), to: toDateKey(now) };
    const [students, conducted, attendanceRate, attendance30, attendanceSummary, upcoming, pendingEvaluation, recentSubmissions, activity, finance, academics, unreadMessages] =
      await Promise.all([
        this.students.listAll(),
        this.scheduling.countConducted(now),
        this.attendance.overallRate(),
        this.attendance.overallRate(last30),
        this.attendance.summary(),
        this.scheduling.upcoming(5, now),
        this.assignments.pendingEvaluationCount(),
        this.assignments.recentSubmissions(5),
        this.notifications.recent(TEACHER_USER_ID, 8),
        this.payments.summary(),
        this.academics.classOverview(),
        this.messaging.unreadCount(TEACHER_USER_ID),
      ]);

    return {
      stats: {
        totalStudents: students.filter((s) => s.status === 'active').length,
        inactiveStudents: students.filter((s) => s.status === 'inactive').length,
        classesConducted: conducted,
        attendanceSessions: attendanceSummary.totalSessions,
        attendanceRate,
        attendanceRateLast30Days: attendance30,
        pendingEvaluation,
        totalCollected: finance.totalCollected,
        collectedThisMonth: finance.collectedThisMonth,
        outstanding: finance.outstanding,
        overdue: finance.overdue,
        classAverage: academics.overallAverage,
        unreadMessages,
      },
      currency: finance.currency,
      upcomingClasses: upcoming,
      recentSubmissions,
      recentActivity: activity,
      lowAttendance: attendanceSummary.lowAttendance.slice(0, 5),
      attendanceTrend: attendanceSummary.trend.slice(-10),
      academicOverview: {
        examComparison: academics.examComparison.slice(-6),
        distribution: academics.distribution,
        topPerformers: academics.topPerformers,
        needsAttention: academics.needsAttention.slice(0, 5),
      },
      collectedByMonth: finance.collectedByMonth.slice(-6),
    };
  }

  async student(studentId: string, now = new Date()) {
    const [performance, exams, attendance, assignments, upcoming, resources, account, announcements, unreadMessages] = await Promise.all([
      this.academics.studentPerformance(studentId),
      this.academics.listExamsForStudent(studentId),
      this.attendance.studentAttendance(studentId),
      this.assignments.listForStudent(studentId),
      this.scheduling.upcoming(5, now),
      this.resources.recentForStudent(studentId, 5),
      this.payments.studentAccount(studentId),
      this.scheduling.listAnnouncements(3),
      this.messaging.unreadCount(studentId),
    ]);

    const pending = assignments.filter((a) => a.status === 'pending');
    return {
      performance: {
        overallAverage: performance.overallAverage,
        examsTaken: performance.examsTaken,
        overallRank: performance.overallRank,
        rankedStudents: performance.rankedStudents,
        improvement: performance.improvement,
        progression: performance.progression.slice(-8),
      },
      latestMarks: exams.slice(0, 3),
      attendance: attendance.summary,
      pendingAssignments: pending
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 5)
        .map((a) => ({ id: a.id, title: a.title, dueDate: a.dueDate, overdue: new Date(a.dueDate) < now })),
      pendingAssignmentCount: pending.length,
      upcomingClasses: upcoming,
      recentResources: resources.map(({ studentIds: _ids, ...r }) => r),
      payments: { ...account.totals, nextDue: account.nextDue },
      announcements,
      unreadMessages,
    };
  }
}
