/**
 * Types mirroring the backend API responses.
 * Keep in sync with backend/src/modules/<module>/*.types.ts and service return values.
 */

export type Role = 'teacher' | 'student';

export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface FileReference {
  fileId: string;
  name: string;
  mimeType: string;
  size: number;
}

// ─── Auth ──────────────────────────────────────────────────────────────────
export interface CurrentUser {
  userId: string;
  role: Role;
  email: string;
  name: string;
  picture?: string;
  hasPassword: boolean;
  lastLoginAt?: string;
}

export interface LoginOptions {
  googleEnabled: boolean;
  passwordEnabled: boolean;
  devLoginEnabled: boolean;
  storageDriver: 'local' | 'google-drive';
}

// ─── Settings ──────────────────────────────────────────────────────────────
export interface ClassSettings {
  id: 'settings';
  className: string;
  currency: string;
  lowAttendanceThreshold: number;
  passMark: number;
  paymentReminderDays: number;
  updatedAt: string;
}

// ─── Students ──────────────────────────────────────────────────────────────
export type StudentStatus = 'active' | 'inactive';

export interface Student extends BaseEntity {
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
  enrollmentDate: string;
  status: StudentStatus;
}

export interface StudentSummary {
  id: string;
  studentCode: string;
  fullName: string;
  email: string;
  status: StudentStatus;
  hasAvatar: boolean;
}

export interface StudentInput {
  fullName: string;
  email: string;
  phone?: string;
  grade?: string;
  school?: string;
  guardianName?: string;
  guardianPhone?: string;
  address?: string;
  notes?: string;
  enrollmentDate?: string;
  password?: string;
}

// ─── Academics ─────────────────────────────────────────────────────────────
export type ExamType = 'exam' | 'quiz' | 'test' | 'assessment';

export interface Exam extends BaseEntity {
  title: string;
  subject: string;
  type: ExamType;
  examDate: string;
  maxMarks: number;
  description?: string;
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

export interface ExamWithStats extends Exam {
  statistics: ExamStatistics;
}

export interface StudentExamResult extends Exam {
  score: number | null;
  remarks?: string;
  percentage: number | null;
  grade: string | null;
}

export interface ExamResultRow {
  studentId: string;
  studentCode: string;
  fullName: string;
  recorded: boolean;
  score: number | null;
  remarks?: string;
  percentage: number | null;
  grade: string | null;
  rank: number | null;
}

export interface ExamResults {
  exam: Exam;
  statistics: ExamStatistics;
  results: ExamResultRow[];
}

export interface StudentExamDetail {
  exam: Exam;
  statistics: ExamStatistics;
  result: ExamResultRow;
  rankedStudents: number;
}

export interface ProgressPoint {
  examId: string;
  title: string;
  subject: string;
  examDate: string;
  score: number | null;
  maxMarks: number;
  percentage: number | null;
  classAverage: number;
  rank: number | null;
  rankedStudents: number;
  grade: string | null;
}

export interface StudentPerformance {
  overallAverage: number;
  examsTaken: number;
  progression: ProgressPoint[];
  subjects: Array<{ subject: string; average: number; exams: number }>;
  latest: ProgressPoint | null;
  previous: ProgressPoint | null;
  improvement: number | null;
  best: ProgressPoint | null;
  averageRank: number | null;
  overallRank: number | null;
  rankedStudents: number;
}

export interface StudentStanding {
  studentId: string;
  average: number;
  examsTaken: number;
  rank: number;
  fullName?: string;
  studentCode?: string;
}

export interface ExamComparison {
  examId: string;
  title: string;
  subject: string;
  examDate: string;
  averagePercentage: number;
  highestPercentage: number | null;
  lowestPercentage: number | null;
  passRate: number;
  attempted: number;
}

export interface ClassOverview {
  totalExams: number;
  overallAverage: number;
  passMark: number;
  examComparison: ExamComparison[];
  subjects: Array<{ subject: string; averagePercentage: number; exams: number }>;
  distribution: GradeBand[];
  rankings: StudentStanding[];
  topPerformers: StudentStanding[];
  needsAttention: StudentStanding[];
}

// ─── Attendance ────────────────────────────────────────────────────────────
export type AttendanceStatus = 'present' | 'absent' | 'late';

export interface AttendanceTally {
  total: number;
  present: number;
  absent: number;
  late: number;
  attendanceRate: number;
}

export interface AttendanceRecord {
  studentId: string;
  status: AttendanceStatus;
  note?: string;
}

export interface AttendanceSessionSummary extends BaseEntity, AttendanceTally {
  date: string;
  title: string;
  scheduleId?: string;
  notes?: string;
}

export interface AttendanceSessionDetail extends BaseEntity {
  date: string;
  title: string;
  scheduleId?: string;
  notes?: string;
  records: Array<AttendanceRecord & { fullName: string }>;
  summary: AttendanceTally;
}

export interface StudentAttendanceRate extends AttendanceTally {
  studentId: string;
  fullName: string;
  studentCode: string;
  status: StudentStatus;
  belowThreshold: boolean;
}

export interface AttendanceSummary {
  totalSessions: number;
  overall: AttendanceTally;
  threshold: number;
  students: StudentAttendanceRate[];
  lowAttendance: StudentAttendanceRate[];
  trend: Array<AttendanceTally & { date: string; title: string }>;
  monthly: Array<AttendanceTally & { month: string }>;
}

export interface StudentAttendance {
  student: { id: string; fullName: string; studentCode: string };
  summary: AttendanceTally & { belowThreshold: boolean };
  threshold: number;
  records: Array<{ sessionId: string; date: string; title: string; status: AttendanceStatus; note?: string }>;
  monthly: Array<AttendanceTally & { month: string }>;
}

// ─── Resources ─────────────────────────────────────────────────────────────
export type ResourceType = 'pdf' | 'youtube' | 'link' | 'note' | 'presentation';

export interface Resource extends BaseEntity {
  title: string;
  description?: string;
  type: ResourceType;
  topic?: string;
  lesson?: string;
  url?: string;
  youtubeVideoId?: string;
  file?: FileReference;
  audience: 'all' | 'selected';
  studentIds: string[];
}

// ─── Assignments ───────────────────────────────────────────────────────────
export type SubmissionStatus = 'pending' | 'submitted' | 'late' | 'evaluated';

export interface Assignment extends BaseEntity {
  title: string;
  description: string;
  instructions?: string;
  dueDate: string;
  maxMarks: number;
  allowLateSubmissions: boolean;
  attachments: FileReference[];
  audience: 'all' | 'selected';
  studentIds: string[];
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

export interface TeacherAssignment extends Assignment {
  stats: { assigned: number; submitted: number; evaluated: number; awaitingEvaluation: number };
}

export interface StudentAssignment extends Assignment {
  status: SubmissionStatus;
  submission: Submission | null;
}

export interface SubmissionRow {
  studentId: string;
  studentCode: string;
  fullName: string;
  status: SubmissionStatus;
  submission: Submission | null;
}

// ─── Scheduling ────────────────────────────────────────────────────────────
export type ClassDisplayStatus = 'scheduled' | 'cancelled' | 'completed';

export interface ClassSession extends BaseEntity {
  title: string;
  topic?: string;
  description?: string;
  startsAt: string;
  endsAt: string;
  location?: string;
  meetingUrl?: string;
  status: 'scheduled' | 'cancelled';
  cancellationReason?: string;
  seriesId?: string;
  displayStatus: ClassDisplayStatus;
}

export interface Announcement extends BaseEntity {
  title: string;
  body: string;
  pinned: boolean;
}

// ─── Payments ──────────────────────────────────────────────────────────────
export type FeeFrequency = 'monthly' | 'term' | 'one-time';
export type PaymentMethod = 'cash' | 'bank-transfer' | 'card' | 'online' | 'cheque' | 'other';
export type ChargeStatus = 'paid' | 'partially-paid' | 'pending' | 'overdue';

export interface FeePlan extends BaseEntity {
  name: string;
  amount: number;
  frequency: FeeFrequency;
  description?: string;
  active: boolean;
}

export interface Charge extends BaseEntity {
  studentId: string;
  feePlanId?: string;
  description: string;
  period?: string;
  amount: number;
  dueDate: string;
  paid: number;
  balance: number;
  status: ChargeStatus;
  studentName?: string;
}

export interface Payment extends BaseEntity {
  studentId: string;
  chargeId: string;
  amount: number;
  paidOn: string;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  studentName?: string;
  chargeDescription?: string;
}

export interface AccountTotals {
  totalCharged: number;
  totalPaid: number;
  outstanding: number;
  overdue: number;
}

export interface StudentAccount {
  student: { id: string; fullName: string; studentCode: string };
  totals: AccountTotals;
  nextDue: Charge | null;
  charges: Charge[];
  payments: Payment[];
  feePlans: FeePlan[];
}

export interface PaymentSummary {
  totalCollected: number;
  collectedThisMonth: number;
  outstanding: number;
  overdue: number;
  totalCharged: number;
  statusCounts: Record<ChargeStatus, number>;
  collectedByMonth: Array<{ month: string; amount: number }>;
  byMethod: Array<{ method: PaymentMethod; amount: number }>;
  studentsWithOutstanding: Array<{ studentId: string; fullName: string; studentCode: string; outstanding: number; overdue: number; charges: number }>;
  currency: string;
}

// ─── Messaging ─────────────────────────────────────────────────────────────
export interface Message extends BaseEntity {
  studentId: string;
  senderId: string;
  recipientId: string;
  body: string;
  attachment?: FileReference;
  readAt?: string;
}

export interface Conversation {
  studentId: string;
  participant: { id: string; name: string; role: Role; studentCode?: string; hasAvatar?: boolean };
  lastMessage: Message | null;
  unreadCount: number;
  online: boolean;
}

// ─── Notifications ─────────────────────────────────────────────────────────
export type NotificationType = 'assignment' | 'resource' | 'schedule' | 'announcement' | 'message' | 'exam' | 'payment' | 'student' | 'system';

export interface AppNotification extends BaseEntity {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
  readAt?: string;
}

// ─── Reports ───────────────────────────────────────────────────────────────
export type ReportType =
  | 'student-academic'
  | 'class-performance'
  | 'exam-results'
  | 'attendance'
  | 'attendance-monthly'
  | 'payments'
  | 'outstanding-payments';

export interface ReportCatalogEntry {
  type: ReportType;
  label: string;
  category: 'academic' | 'attendance' | 'financial';
}

// ─── Dashboards ────────────────────────────────────────────────────────────
export interface TeacherDashboard {
  stats: {
    totalStudents: number;
    inactiveStudents: number;
    classesConducted: number;
    attendanceSessions: number;
    attendanceRate: number;
    attendanceRateLast30Days: number;
    pendingEvaluation: number;
    totalCollected: number;
    collectedThisMonth: number;
    outstanding: number;
    overdue: number;
    classAverage: number;
    unreadMessages: number;
  };
  currency: string;
  upcomingClasses: ClassSession[];
  recentSubmissions: Array<{ submissionId: string; assignmentId: string; assignmentTitle: string; studentId: string; studentName: string; submittedAt: string; late: boolean }>;
  recentActivity: AppNotification[];
  lowAttendance: StudentAttendanceRate[];
  attendanceTrend: Array<AttendanceTally & { date: string; title: string }>;
  academicOverview: {
    examComparison: ExamComparison[];
    distribution: GradeBand[];
    topPerformers: StudentStanding[];
    needsAttention: StudentStanding[];
  };
  collectedByMonth: Array<{ month: string; amount: number }>;
}

export interface StudentDashboard {
  performance: {
    overallAverage: number;
    examsTaken: number;
    overallRank: number | null;
    rankedStudents: number;
    improvement: number | null;
    progression: ProgressPoint[];
  };
  latestMarks: StudentExamResult[];
  attendance: AttendanceTally & { belowThreshold: boolean };
  pendingAssignments: Array<{ id: string; title: string; dueDate: string; overdue: boolean }>;
  pendingAssignmentCount: number;
  upcomingClasses: ClassSession[];
  recentResources: Resource[];
  payments: AccountTotals & { nextDue: Charge | null };
  announcements: Announcement[];
  unreadMessages: number;
}

// ─── System ────────────────────────────────────────────────────────────────
export interface StorageStatus {
  driver: 'local' | 'google-drive';
  connected: boolean;
  location: string;
  message?: string;
}

export interface BackupInfo {
  id: string;
  name: string;
  createdAt: string;
  size?: number;
}
