import { useQuery } from '@tanstack/react-query';
import { ArrowDownRight, ArrowUpRight, BookOpen, CalendarCheck, ClipboardList, CreditCard, GraduationCap, Megaphone, Pin, PlayCircle, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/components/chart-card';
import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/states';
import { StatusBadge } from '@/components/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/contexts/auth-context';
import { useCurrency } from '@/hooks/use-settings';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { StudentDashboard } from '@/types/api';
import { cn } from '@/utils/cn';
import { axisProps, chartColors, tooltipStyle } from '@/utils/chart-theme';
import { formatCurrency, formatDate, formatPercent, formatRelativeDay, timeAgo } from '@/utils/format';

/** Student home: progress, attendance, what's due and what's new. */
export default function StudentDashboardPage() {
  const { user } = useAuth();
  const currency = useCurrency();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.studentDashboard,
    queryFn: () => api.get<StudentDashboard>('/dashboard/student'),
  });

  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;
  const { performance, attendance, payments } = data;
  const improvement = performance.improvement;

  return (
    <div className="space-y-6">
      <PageHeader title={`Hi, ${user?.name.split(' ')[0]} 👋`} description="Here’s your learning snapshot." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Overall average"
          value={formatPercent(performance.overallAverage)}
          icon={GraduationCap}
          hint={
            improvement === null ? (
              `${performance.examsTaken} exams taken`
            ) : (
              <span className={cn('inline-flex items-center gap-1 font-medium', improvement >= 0 ? 'text-success' : 'text-destructive')}>
                {improvement >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                {Math.abs(improvement)} pts since last exam
              </span>
            )
          }
        />
        <StatCard
          label="Class rank"
          value={performance.overallRank ? `#${performance.overallRank}` : '—'}
          icon={Trophy}
          tone="warning"
          hint={performance.rankedStudents ? `out of ${performance.rankedStudents} students` : 'No ranked exams yet'}
        />
        <StatCard
          label="Attendance"
          value={formatPercent(attendance.attendanceRate)}
          icon={CalendarCheck}
          tone={attendance.belowThreshold ? 'destructive' : 'success'}
          hint={<Progress value={attendance.attendanceRate} className="mt-1 h-1.5" indicatorClassName={attendance.belowThreshold ? 'bg-destructive' : 'bg-success'} />}
        />
        <StatCard
          label="Pending assignments"
          value={data.pendingAssignmentCount}
          icon={ClipboardList}
          tone="accent"
          hint={<Link to="/student/assignments" className="text-primary hover:underline">View assignments</Link>}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard title="My progress" description="Your score vs class average" className="lg:col-span-2">
          {performance.progression.length === 0 ? (
            <EmptyState title="No results yet" description="Your marks will appear here after your first exam." className="h-full" />
          ) : (
            <ResponsiveContainer>
              <LineChart data={performance.progression} margin={{ left: -16 }}>
                <CartesianGrid vertical={false} stroke={chartColors.grid} />
                <XAxis dataKey="title" {...axisProps} tickFormatter={(t: string) => (t.length > 10 ? `${t.slice(0, 9)}…` : t)} />
                <YAxis domain={[0, 100]} {...axisProps} />
                <Tooltip {...tooltipStyle} formatter={(v: number) => `${v}%`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="percentage" name="My score" stroke={chartColors.primary} strokeWidth={2.5} dot={{ r: 4 }} connectNulls />
                <Line type="monotone" dataKey="classAverage" name="Class average" stroke={chartColors.accent} strokeDasharray="5 5" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Latest marks</CardTitle>
            <Button variant="link" size="sm" asChild className="px-0">
              <Link to="/student/performance">Details</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.latestMarks.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No marks yet</p>}
            {data.latestMarks.map((exam) => (
              <div key={exam.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{exam.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {exam.subject} · {formatDate(exam.examDate)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold">{exam.score === null ? 'Absent' : `${exam.score}/${exam.maxMarks}`}</p>
                  {exam.grade && <Badge variant="secondary">Grade {exam.grade}</Badge>}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Due soon</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.pendingAssignments.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">You’re all caught up ✨</p>}
            {data.pendingAssignments.map((a) => (
              <Link key={a.id} to={`/student/assignments/${a.id}`} className="flex items-center justify-between gap-2 rounded-lg border p-3 hover:bg-muted/50">
                <span className="truncate text-sm font-medium">{a.title}</span>
                <Badge variant={a.overdue ? 'destructive' : 'secondary'}>{a.overdue ? 'Overdue' : formatRelativeDay(a.dueDate)}</Badge>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Upcoming classes</CardTitle>
            <Button variant="link" size="sm" asChild className="px-0">
              <Link to="/student/schedule">Schedule</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.upcomingClasses.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No classes scheduled</p>}
            {data.upcomingClasses.map((session) => (
              <div key={session.id} className="rounded-lg border p-3">
                <p className="truncate text-sm font-medium">{session.title}</p>
                <p className="text-xs text-muted-foreground">
                  {formatRelativeDay(session.startsAt)}
                  {session.topic ? ` · ${session.topic}` : ''}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Payments</CardTitle>
            <CreditCard className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="text-xs text-muted-foreground">Outstanding balance</p>
              <p className={cn('text-2xl font-semibold', payments.outstanding > 0 ? 'text-destructive' : 'text-success')}>{formatCurrency(payments.outstanding, currency)}</p>
            </div>
            {payments.overdue > 0 && <Badge variant="destructive">{formatCurrency(payments.overdue, currency)} overdue</Badge>}
            {payments.nextDue ? (
              <div className="rounded-lg bg-muted/60 p-3 text-sm">
                <p className="font-medium">{payments.nextDue.description}</p>
                <p className="text-xs text-muted-foreground">
                  {formatCurrency(payments.nextDue.balance, currency)} due {formatDate(payments.nextDue.dueDate)}
                </p>
                <StatusBadge status={payments.nextDue.status} className="mt-2" />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No upcoming payments</p>
            )}
            <Button variant="outline" size="sm" asChild className="w-full">
              <Link to="/student/payments">View payment history</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>New resources</CardTitle>
            <Button variant="link" size="sm" asChild className="px-0">
              <Link to="/student/resources">Browse all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.recentResources.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No resources shared yet</p>}
            {data.recentResources.map((resource) => (
              <Link key={resource.id} to="/student/resources" className="flex items-center gap-3 rounded-lg p-2 hover:bg-muted/50">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10 text-accent">
                  {resource.type === 'youtube' ? <PlayCircle className="h-4 w-4" /> : <BookOpen className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{resource.title}</p>
                  <p className="text-xs text-muted-foreground">{resource.topic ?? 'General'} · {timeAgo(resource.createdAt)}</p>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Announcements</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.announcements.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No announcements</p>}
            {data.announcements.map((announcement) => (
              <div key={announcement.id} className="rounded-lg border p-3">
                <div className="flex items-center gap-2">
                  {announcement.pinned ? <Pin className="h-3.5 w-3.5 text-warning" /> : <Megaphone className="h-3.5 w-3.5 text-primary" />}
                  <p className="text-sm font-medium">{announcement.title}</p>
                </div>
                <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{announcement.body}</p>
                <p className="mt-1 text-xs text-muted-foreground">{timeAgo(announcement.createdAt)}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
