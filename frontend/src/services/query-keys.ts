/**
 * Central React Query keys. Using these everywhere means a mutation in one
 * feature can reliably invalidate data shown by another (e.g. recording a
 * payment refreshes the dashboard).
 */
export const queryKeys = {
  me: ['auth', 'me'] as const,
  loginOptions: ['auth', 'options'] as const,
  settings: ['settings'] as const,

  students: (params?: object) => ['students', 'list', params ?? {}] as const,
  studentOptions: ['students', 'options'] as const,
  student: (id: string) => ['students', 'detail', id] as const,
  myProfile: ['students', 'me'] as const,

  exams: (params?: object) => ['academics', 'exams', params ?? {}] as const,
  exam: (id: string) => ['academics', 'exam', id] as const,
  subjects: ['academics', 'subjects'] as const,
  classOverview: (params?: object) => ['academics', 'overview', params ?? {}] as const,
  studentPerformance: (studentId: string) => ['academics', 'performance', studentId] as const,

  attendanceSessions: (params?: object) => ['attendance', 'sessions', params ?? {}] as const,
  attendanceSession: (id: string) => ['attendance', 'session', id] as const,
  attendanceSummary: (params?: object) => ['attendance', 'summary', params ?? {}] as const,
  studentAttendance: (studentId: string, params?: object) => ['attendance', 'student', studentId, params ?? {}] as const,

  resources: (params?: object) => ['resources', 'list', params ?? {}] as const,
  resourceTopics: ['resources', 'topics'] as const,

  assignments: ['assignments', 'list'] as const,
  assignment: (id: string) => ['assignments', 'detail', id] as const,
  assignmentSubmissions: (id: string) => ['assignments', 'submissions', id] as const,
  studentAssignmentHistory: (studentId: string) => ['assignments', 'history', studentId] as const,

  classes: (params?: object) => ['scheduling', 'classes', params ?? {}] as const,
  upcomingClasses: ['scheduling', 'upcoming'] as const,
  announcements: ['scheduling', 'announcements'] as const,

  paymentSummary: (params?: object) => ['payments', 'summary', params ?? {}] as const,
  feePlans: ['payments', 'fee-plans'] as const,
  charges: (params?: object) => ['payments', 'charges', params ?? {}] as const,
  paymentRecords: (params?: object) => ['payments', 'records', params ?? {}] as const,
  studentAccount: (studentId: string) => ['payments', 'account', studentId] as const,

  conversations: ['messages', 'conversations'] as const,
  messages: (studentId: string) => ['messages', 'thread', studentId] as const,
  unreadMessages: ['messages', 'unread'] as const,

  notifications: (params?: object) => ['notifications', 'list', params ?? {}] as const,
  unreadNotifications: ['notifications', 'unread'] as const,

  reportCatalog: ['reports', 'catalog'] as const,

  teacherDashboard: ['dashboard', 'teacher'] as const,
  studentDashboard: ['dashboard', 'student'] as const,

  storageStatus: ['system', 'storage'] as const,
  backups: ['system', 'backups'] as const,
};
