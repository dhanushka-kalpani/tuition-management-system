import { BarChart3, CalendarCheck, CalendarDays, ListChecks, Percent, Trash2, TriangleAlert, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/components/chart-card';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { EmptyState, ErrorState, PageSkeleton, TableSkeleton } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api } from '@/services/api-client';
import { cn } from '@/utils/cn';
import { axisProps, chartColors, tooltipStyle } from '@/utils/chart-theme';
import { formatDate, formatMonth, formatPercent } from '@/utils/format';
import { useAttendanceSessions, useAttendanceSummary, type DateRange } from './api';
import { DateRangeFilter } from './date-range-filter';
import { NewSessionDialog } from './new-session-dialog';

/** Teacher: attendance sessions and class-wide attendance analytics. */
export default function TeacherAttendancePage() {
  const [range, setRange] = useState<DateRange>({});
  return (
    <>
      <PageHeader title="Attendance" description="Record attendance for each class and track attendance trends." actions={<NewSessionDialog />} />
      <Tabs defaultValue="sessions">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="sessions">
              <ListChecks className="h-4 w-4" /> Sessions
            </TabsTrigger>
            <TabsTrigger value="summary">
              <BarChart3 className="h-4 w-4" /> Summary
            </TabsTrigger>
          </TabsList>
          <DateRangeFilter value={range} onChange={setRange} />
        </div>
        <TabsContent value="sessions">
          <SessionsTab range={range} />
        </TabsContent>
        <TabsContent value="summary">
          <SummaryTab range={range} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function rateTone(rate: number, threshold: number) {
  if (rate >= threshold) return 'text-success';
  if (rate >= threshold - 15) return 'text-warning';
  return 'text-destructive';
}

function SessionsTab({ range }: { range: DateRange }) {
  const navigate = useNavigate();
  const { data: sessions, isLoading, error, refetch } = useAttendanceSessions(range);
  const remove = useApiMutation({
    mutationFn: (id: string) => api.delete(`/attendance/sessions/${id}`),
    invalidate: [['attendance'], ['dashboard']],
    successMessage: 'Session deleted',
  });

  if (isLoading) return <TableSkeleton />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!sessions?.length) {
    return <EmptyState icon={CalendarCheck} title="No attendance sessions" description="Create a session for each class to start recording attendance." />;
  }

  return (
    <Card>
      <CardContent className="pt-5">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Session</TableHead>
              <TableHead className="text-right">Present</TableHead>
              <TableHead className="text-right">Late</TableHead>
              <TableHead className="text-right">Absent</TableHead>
              <TableHead className="min-w-36">Attendance</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {sessions.map((session) => (
              <TableRow key={session.id} className="cursor-pointer" onClick={() => navigate(`/teacher/attendance/${session.id}`)}>
                <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(session.date)}</TableCell>
                <TableCell className="font-medium">{session.title}</TableCell>
                <TableCell className="text-right text-success">{session.present}</TableCell>
                <TableCell className="text-right text-warning">{session.late}</TableCell>
                <TableCell className="text-right text-destructive">{session.absent}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Progress value={session.attendanceRate} className="h-1.5 flex-1" />
                    <span className="w-12 text-right text-xs font-medium">{formatPercent(session.attendanceRate, 0)}</span>
                  </div>
                </TableCell>
                <TableCell onClick={(event) => event.stopPropagation()}>
                  <ConfirmDialog
                    title="Delete session?"
                    description={`Attendance records for "${session.title}" on ${formatDate(session.date)} will be removed.`}
                    confirmLabel="Delete"
                    destructive
                    onConfirm={() => remove.mutateAsync(session.id)}
                    trigger={
                      <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" aria-label="Delete session">
                        <Trash2 />
                      </Button>
                    }
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function SummaryTab({ range }: { range: DateRange }) {
  const { data, isLoading, error, refetch } = useAttendanceSummary(range);
  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;
  if (data.totalSessions === 0) {
    return <EmptyState icon={BarChart3} title="No attendance data" description="There are no sessions in the selected period." />;
  }

  const trend = data.trend.map((point) => ({ ...point, label: formatDate(point.date) }));
  const monthly = data.monthly.map((point) => ({ ...point, label: formatMonth(point.month) }));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Overall attendance" value={formatPercent(data.overall.attendanceRate)} icon={Percent} hint="Late arrivals count as attended" />
        <StatCard label="Sessions" value={data.totalSessions} icon={CalendarDays} tone="accent" />
        <StatCard label="Present + late" value={data.overall.present + data.overall.late} icon={UserCheck} tone="success" hint={`${data.overall.late} late`} />
        <StatCard label={`Below ${data.threshold}%`} value={data.lowAttendance.length} icon={TriangleAlert} tone={data.lowAttendance.length ? 'destructive' : 'muted'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Attendance trend" description="Attendance rate per session (%)">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={chartColors.grid} strokeDasharray="3 3" />
              <XAxis dataKey="label" {...axisProps} minTickGap={24} />
              <YAxis {...axisProps} domain={[0, 100]} />
              <Tooltip {...tooltipStyle} formatter={(value: number) => [formatPercent(value), 'Attendance']} labelFormatter={(_, payload) => payload?.[0]?.payload.title ?? ''} />
              <ReferenceLine y={data.threshold} stroke={chartColors.destructive} strokeDasharray="4 4" />
              <Line type="monotone" dataKey="attendanceRate" stroke={chartColors.primary} strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Monthly breakdown" description="Present, late and absent records per month">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={chartColors.grid} strokeDasharray="3 3" />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis {...axisProps} allowDecimals={false} />
              <Tooltip {...tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="present" name="Present" stackId="a" fill={chartColors.success} maxBarSize={40} />
              <Bar dataKey="late" name="Late" stackId="a" fill={chartColors.warning} maxBarSize={40} />
              <Bar dataKey="absent" name="Absent" stackId="a" fill={chartColors.destructive} radius={[6, 6, 0, 0]} maxBarSize={40} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Attendance by student</CardTitle>
            <CardDescription>Based on sessions each student was marked in</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead className="text-right">Sessions</TableHead>
                  <TableHead className="text-right">Late</TableHead>
                  <TableHead className="text-right">Absent</TableHead>
                  <TableHead className="min-w-40">Rate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.students.map((student) => (
                  <TableRow key={student.studentId} className={cn(student.belowThreshold && 'bg-destructive/5')}>
                    <TableCell>
                      <Link to={`/teacher/students/${student.studentId}`} className="font-medium hover:text-primary hover:underline">
                        {student.fullName}
                      </Link>
                      <p className="text-xs text-muted-foreground">{student.studentCode}</p>
                    </TableCell>
                    <TableCell className="text-right">{student.total}</TableCell>
                    <TableCell className="text-right">{student.late}</TableCell>
                    <TableCell className="text-right">{student.absent}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Progress
                          value={student.attendanceRate}
                          className="h-1.5 flex-1"
                          indicatorClassName={student.belowThreshold ? 'bg-destructive' : 'bg-success'}
                        />
                        <span className={cn('w-12 text-right text-xs font-semibold', rateTone(student.attendanceRate, data.threshold))}>
                          {formatPercent(student.attendanceRate, 0)}
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className={cn(data.lowAttendance.length > 0 && 'border-destructive/40')}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TriangleAlert className="h-4 w-4 text-destructive" /> Poor attendance
            </CardTitle>
            <CardDescription>Active students below {data.threshold}%</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.lowAttendance.length === 0 && <p className="text-sm text-muted-foreground">No students are below the threshold. 🎉</p>}
            {data.lowAttendance.map((student) => (
              <Link
                key={student.studentId}
                to={`/teacher/students/${student.studentId}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm transition-colors hover:bg-destructive/10"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{student.fullName}</span>
                  <span className="text-xs text-muted-foreground">{student.absent} absences</span>
                </span>
                <span className="shrink-0 font-semibold text-destructive">{formatPercent(student.attendanceRate, 0)}</span>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
