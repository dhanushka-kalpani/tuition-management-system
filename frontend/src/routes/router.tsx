import { lazy } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { AppLayout } from '@/layouts/app-layout';
import { HomeRedirect, RequireRole } from './guards';
import { NotFoundPage, RouteErrorPage } from './error-pages';

// Pages are code-split so each role only downloads what it uses.
const LoginPage = lazy(() => import('@/features/auth/login-page'));
const TeacherDashboardPage = lazy(() => import('@/features/dashboard/teacher-dashboard-page'));
const StudentDashboardPage = lazy(() => import('@/features/dashboard/student-dashboard-page'));
const StudentsPage = lazy(() => import('@/features/students/students-page'));
const StudentProfilePage = lazy(() => import('@/features/students/student-profile-page'));
const TeacherAcademicsPage = lazy(() => import('@/features/academics/teacher-academics-page'));
const ExamDetailPage = lazy(() => import('@/features/academics/exam-detail-page'));
const StudentPerformancePage = lazy(() => import('@/features/academics/student-performance-page'));
const TeacherAttendancePage = lazy(() => import('@/features/attendance/teacher-attendance-page'));
const AttendanceSessionPage = lazy(() => import('@/features/attendance/attendance-session-page'));
const StudentAttendancePage = lazy(() => import('@/features/attendance/student-attendance-page'));
const ResourcesPage = lazy(() => import('@/features/resources/resources-page'));
const TeacherAssignmentsPage = lazy(() => import('@/features/assignments/teacher-assignments-page'));
const TeacherAssignmentDetailPage = lazy(() => import('@/features/assignments/teacher-assignment-detail-page'));
const StudentAssignmentsPage = lazy(() => import('@/features/assignments/student-assignments-page'));
const StudentAssignmentDetailPage = lazy(() => import('@/features/assignments/student-assignment-detail-page'));
const SchedulePage = lazy(() => import('@/features/scheduling/schedule-page'));
const MessagesPage = lazy(() => import('@/features/messaging/messages-page'));
const TeacherPaymentsPage = lazy(() => import('@/features/payments/teacher-payments-page'));
const StudentPaymentsPage = lazy(() => import('@/features/payments/student-payments-page'));
const ReportsPage = lazy(() => import('@/features/reports/reports-page'));
const NotificationsPage = lazy(() => import('@/features/notifications/notifications-page'));
const SettingsPage = lazy(() => import('@/features/settings/settings-page'));
const ProfilePage = lazy(() => import('@/features/settings/profile-page'));

export const router = createBrowserRouter([
  { path: '/', element: <HomeRedirect /> },
  { path: '/login', element: <LoginPage />, errorElement: <RouteErrorPage /> },
  {
    path: '/teacher',
    element: <RequireRole role="teacher" />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <TeacherDashboardPage /> },
          { path: 'students', element: <StudentsPage /> },
          { path: 'students/:id', element: <StudentProfilePage /> },
          { path: 'academics', element: <TeacherAcademicsPage /> },
          { path: 'academics/exams/:id', element: <ExamDetailPage /> },
          { path: 'attendance', element: <TeacherAttendancePage /> },
          { path: 'attendance/:id', element: <AttendanceSessionPage /> },
          { path: 'assignments', element: <TeacherAssignmentsPage /> },
          { path: 'assignments/:id', element: <TeacherAssignmentDetailPage /> },
          { path: 'resources', element: <ResourcesPage /> },
          { path: 'schedule', element: <SchedulePage /> },
          { path: 'messages', element: <MessagesPage /> },
          { path: 'payments', element: <TeacherPaymentsPage /> },
          { path: 'reports', element: <ReportsPage /> },
          { path: 'notifications', element: <NotificationsPage /> },
          { path: 'settings', element: <SettingsPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
  {
    path: '/student',
    element: <RequireRole role="student" />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <StudentDashboardPage /> },
          { path: 'performance', element: <StudentPerformancePage /> },
          { path: 'attendance', element: <StudentAttendancePage /> },
          { path: 'assignments', element: <StudentAssignmentsPage /> },
          { path: 'assignments/:id', element: <StudentAssignmentDetailPage /> },
          { path: 'resources', element: <ResourcesPage /> },
          { path: 'schedule', element: <SchedulePage /> },
          { path: 'messages', element: <MessagesPage /> },
          { path: 'payments', element: <StudentPaymentsPage /> },
          { path: 'reports', element: <ReportsPage /> },
          { path: 'notifications', element: <NotificationsPage /> },
          { path: 'profile', element: <ProfilePage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
], {
  future: { v7_relativeSplatPath: true, v7_fetcherPersist: true, v7_normalizeFormMethod: true, v7_partialHydration: true, v7_skipActionErrorRevalidation: true },
});
