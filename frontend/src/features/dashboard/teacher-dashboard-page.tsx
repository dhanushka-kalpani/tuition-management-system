import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, CalendarDays, ClipboardCheck, CreditCard, GraduationCap, MapPin, MessageSquare, Users, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/components/chart-card';
import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/contexts/auth-context';
import { NotificationIcon } from '@/features/notifications/notification-icon';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { TeacherDashboard } from '@/types/api';
import { axisProps, chartColors, tooltipStyle } from '@/utils/chart-theme';
import { formatCompactCurrency, formatCurrency, formatDate, formatMonth, formatPercent, formatRelativeDay, timeAgo } from '@/utils/format';

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

/** Teacher home: headline metrics, charts and what needs attention today. */
export default function TeacherDashboardPage() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.teacherDashboard,
    queryFn: () => api.get<TeacherDashboard>('/dashboard/teacher'),
  });

  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;
  const { stats, currency } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting()}, ${user?.name.split(' ')[0] ?? 'Teacher'}`}
        description="Here’s what’s happening in your class."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/teacher/attendance">
                <CalendarCheck /> Take attendance
              </Link>
            </Button>
            <Button asChild>
              <Link to="/teacher/students">
                <Users /> Manage students
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active students" value={stats.totalStudents} icon={Users} hint={`${stats.inactiveStudents} inactive`} />
        <StatCard label="Classes conducted" value={stats.classesConducted} icon={CalendarDays} tone="accent" hint={`${stats.attendanceSessions} attendance sessions recorded`} />
        <StatCard
          label="Attendance rate"
          value={formatPercent(stats.attendanceRate)}
          icon={CalendarCheck}
          tone="success"
          hint={`${formatPercent(stats.attendanceRateLast30Days)} in the last 30 days`}
        />
        <StatCard label="Class average" value={formatPercent(stats.classAverage)} icon={GraduationCap} tone="primary" hint="Across all examinations" />
        <StatCard label="Awaiting evaluation" value={stats.pendingEvaluation} icon={ClipboardCheck} tone="warning" hint="Assignment submissions to mark" />
        <StatCard label="Collected this month" value={formatCompactCurrency(stats.collectedThisMonth, currency)} icon={Wallet} tone="success" hint={`${formatCurrency(stats.totalCollected, currency)} all time`} />
        <StatCard label="Outstanding fees" value={formatCompactCurrency(stats.outstanding, currency)} icon={CreditCard} tone="destructive" hint={`${formatCurrency(stats.overdue, currency)} overdue`} />
        <StatCard label="Unread messages" value={stats.unreadMessages} icon={MessageSquare} tone="muted" hint={<Link className="text-primary hover:underline" to="/teacher/messages">Open messages</Link>} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard title="Academic performance" description="Average and highest % in recent examinations" className="lg:col-span-2">
          {data.academicOverview.examComparison.length === 0 ? (
            <EmptyState title="No examinations yet" description="Create an exam and enter marks to see trends." className="h-full" />
          ) : (
            <ResponsiveContainer>
              <BarChart data={data.academicOverview.examComparison} margin={{ left: -16 }}>
                <CartesianGrid vertical={false} stroke={chartColors.grid} />
                <XAxis dataKey="title" {...axisProps} interval={0} tickFormatter={(t: string) => (t.length > 12 ? `${t.slice(0, 11)}…` : t)} />
                <YAxis domain={[0, 100]} {...axisProps} />
                <Tooltip {...tooltipStyle} formatter={(v: number) => `${v}%`} />
                <Bar dataKey="averagePercentage" name="Average" fill={chartColors.primary} radius={[6, 6, 0, 0]} />
                <Bar dataKey="highestPercentage" name="Highest" fill={chartColors.accent} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Upcoming classes</CardTitle>
            <Button variant="link" size="sm" asChild className="px-0">
              <Link to="/teacher/schedule">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.upcomingClasses.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No upcoming classes scheduled</p>}
            {data.upcomingClasses.map((session) => (
              <div key={session.id} className="flex gap-3 rounded-lg border p-3">
                <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <span className="text-[10px] font-semibold uppercase">{new Date(session.startsAt).toLocaleString('en', { month: 'short' })}</span>
                  <span className="text-base font-bold leading-none">{new Date(session.startsAt).getDate()}</span>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{session.title}</p>
                  <p className="text-xs text-muted-foreground">{formatRelativeDay(session.startsAt)}</p>
                  {session.location && (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="h-3 w-3" /> {session.location}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard title="Attendance trend" description="Last 10 sessions" height={220}>
          {data.attendanceTrend.length === 0 ? (
            <EmptyState title="No attendance yet" className="h-full" />
          ) : (
            <ResponsiveContainer>
              <LineChart data={data.attendanceTrend} margin={{ left: -16 }}>
                <CartesianGrid vertical={false} stroke={chartColors.grid} />
                <XAxis dataKey="date" {...axisProps} tickFormatter={(d: string) => d.slice(5)} />
                <YAxis domain={[0, 100]} {...axisProps} />
                <Tooltip {...tooltipStyle} formatter={(v: number) => `${v}%`} labelFormatter={(d: string) => formatDate(d)} />
                <Line type="monotone" dataKey="attendanceRate" name="Attendance" stroke={chartColors.success} strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Fee collections" description="Last 6 months" height={220}>
          <ResponsiveContainer>
            <BarChart data={data.collectedByMonth} margin={{ left: -8 }}>
              <CartesianGrid vertical={false} stroke={chartColors.grid} />
              <XAxis dataKey="month" {...axisProps} tickFormatter={formatMonth} />
              <YAxis {...axisProps} tickFormatter={(v: number) => new Intl.NumberFormat('en', { notation: 'compact' }).format(v)} />
              <Tooltip {...tooltipStyle} formatter={(v: number) => formatCurrency(v, currency)} labelFormatter={formatMonth} />
              <Bar dataKey="amount" name="Collected" fill={chartColors.accent} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <Card>
          <CardHeader>
            <CardTitle>Needs attention</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Low attendance</p>
              {data.lowAttendance.length === 0 && <p className="text-sm text-muted-foreground">Everyone is above the threshold 🎉</p>}
              {data.lowAttendance.map((s) => (
                <Link key={s.studentId} to={`/teacher/students/${s.studentId}`} className="block space-y-1 rounded-md p-1 hover:bg-muted/50">
                  <div className="flex justify-between text-sm">
                    <span className="truncate">{s.fullName}</span>
                    <span className="font-medium text-destructive">{formatPercent(s.attendanceRate)}</span>
                  </div>
                  <Progress value={s.attendanceRate} className="h-1.5" indicatorClassName="bg-destructive" />
                </Link>
              ))}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Low performance</p>
              {data.academicOverview.needsAttention.length === 0 && <p className="text-sm text-muted-foreground">No students flagged</p>}
              {data.academicOverview.needsAttention.map((s) => (
                <Link key={s.studentId} to={`/teacher/students/${s.studentId}`} className="flex justify-between rounded-md p-1 text-sm hover:bg-muted/50">
                  <span className="truncate">{s.fullName}</span>
                  <Badge variant="warning">{formatPercent(s.average)}</Badge>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Submissions to evaluate</CardTitle>
            <Button variant="link" size="sm" asChild className="px-0">
              <Link to="/teacher/assignments">All assignments</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.recentSubmissions.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Nothing waiting for you</p>}
            {data.recentSubmissions.map((s) => (
              <Link key={s.submissionId} to={`/teacher/assignments/${s.assignmentId}`} className="flex items-center justify-between gap-3 rounded-lg border p-3 hover:bg-muted/50">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{s.studentName}</p>
                  <p className="truncate text-xs text-muted-foreground">{s.assignmentTitle}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {s.late && <Badge variant="warning">Late</Badge>}
                  <span className="text-xs text-muted-foreground">{timeAgo(s.submittedAt)}</span>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {data.recentActivity.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No recent activity</p>}
            {data.recentActivity.map((activity) => (
              <Link key={activity.id} to={activity.link ?? '/teacher/notifications'} className="flex gap-3 rounded-lg p-2 hover:bg-muted/50">
                <NotificationIcon type={activity.type} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{activity.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{activity.body}</p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(activity.createdAt)}</span>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
