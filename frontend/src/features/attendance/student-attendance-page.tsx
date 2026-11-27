import { CalendarCheck, Clock, Percent, TriangleAlert, UserCheck, UserX } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/components/chart-card';
import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/states';
import { StatusBadge } from '@/components/status-badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/auth-context';
import { axisProps, chartColors, tooltipStyle } from '@/utils/chart-theme';
import { formatDate, formatMonth, formatPercent } from '@/utils/format';
import { useStudentAttendance } from './api';
import { AttendanceCalendar } from './attendance-calendar';

type Filter = 'all' | 'absent' | 'late';

/** Student: personal attendance rate, monthly calendar and records. */
export default function StudentAttendancePage() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useStudentAttendance(user?.userId);
  const [filter, setFilter] = useState<Filter>('all');

  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;

  const header = <PageHeader title="Attendance" description="Your attendance record for every class session." />;
  if (data.summary.total === 0) {
    return (
      <>
        {header}
        <EmptyState icon={CalendarCheck} title="No attendance recorded yet" description="Your attendance will appear here after your first class is marked." />
      </>
    );
  }

  const { summary } = data;
  const records = data.records.filter((r) => filter === 'all' || r.status === filter);
  const monthly = data.monthly.map((m) => ({ ...m, label: formatMonth(m.month) }));

  return (
    <>
      {header}

      {summary.belowThreshold && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <div>
            <p className="font-medium text-destructive">Your attendance is below {data.threshold}%</p>
            <p className="text-muted-foreground">Regular attendance makes a big difference — please speak to your teacher if something is making it hard to attend.</p>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Attendance rate"
          value={formatPercent(summary.attendanceRate)}
          icon={Percent}
          tone={summary.belowThreshold ? 'destructive' : 'success'}
          hint={
            <Progress value={summary.attendanceRate} className="mt-1 h-1.5" indicatorClassName={summary.belowThreshold ? 'bg-destructive' : 'bg-success'} />
          }
        />
        <StatCard label="Present" value={summary.present} icon={UserCheck} tone="success" hint={`of ${summary.total} sessions`} />
        <StatCard label="Late" value={summary.late} icon={Clock} tone="warning" hint="Counted as attended" />
        <StatCard label="Absent" value={summary.absent} icon={UserX} tone="destructive" />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Monthly calendar</CardTitle>
            <CardDescription>Hover a day to see the session</CardDescription>
          </CardHeader>
          <CardContent>
            <AttendanceCalendar records={data.records} />
          </CardContent>
        </Card>

        <ChartCard title="Monthly attendance" description="Attendance rate per month (%)" className="lg:col-span-3" height={320}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={chartColors.grid} strokeDasharray="3 3" />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis {...axisProps} domain={[0, 100]} />
              <Tooltip
                {...tooltipStyle}
                formatter={(value: number, _name, item) => [`${formatPercent(value)} (${item.payload.present + item.payload.late}/${item.payload.total})`, 'Attendance']}
              />
              <ReferenceLine y={data.threshold} stroke={chartColors.destructive} strokeDasharray="4 4" />
              <Bar dataKey="attendanceRate" fill={chartColors.primary} radius={[6, 6, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <Card className="mt-6">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <div className="space-y-1">
            <CardTitle>Attendance records</CardTitle>
            <CardDescription>Newest first</CardDescription>
          </div>
          <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)}>
            <TabsList>
              <TabsTrigger value="all">All ({summary.total})</TabsTrigger>
              <TabsTrigger value="absent">Absent ({summary.absent})</TabsTrigger>
              <TabsTrigger value="late">Late ({summary.late})</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent>
          {records.length === 0 ? (
            <EmptyState icon={CalendarCheck} title={`No ${filter} records`} description="Nothing to show for this filter." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Session</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Note</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((record) => (
                  <TableRow key={record.sessionId}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(record.date)}</TableCell>
                    <TableCell className="font-medium">{record.title}</TableCell>
                    <TableCell>
                      <StatusBadge status={record.status} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">{record.note ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
