import { useQuery } from '@tanstack/react-query';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/components/chart-card';
import { StatCard } from '@/components/stat-card';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/states';
import { StatusBadge } from '@/components/status-badge';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useCurrency } from '@/hooks/use-settings';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { StudentAccount, StudentAssignment, StudentAttendance, StudentPerformance } from '@/types/api';
import { axisProps, chartColors, tooltipStyle } from '@/utils/chart-theme';
import { formatCurrency, formatDate, formatDateTime, formatPercent, humanise } from '@/utils/format';
import { BarChart3, CalendarCheck, CreditCard, Trophy } from 'lucide-react';

/**
 * History tabs on the teacher's student profile. Each tab reads the same
 * endpoints the student portal uses, so both views always agree.
 */

export function AcademicTab({ studentId }: { studentId: string }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.studentPerformance(studentId),
    queryFn: () => api.get<StudentPerformance>(`/academics/students/${studentId}/performance`),
  });
  if (isLoading) return <TableSkeleton />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;
  if (data.progression.length === 0) return <EmptyState icon={BarChart3} title="No exam results yet" />;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Overall average" value={formatPercent(data.overallAverage)} icon={BarChart3} />
        <StatCard label="Class rank" value={data.overallRank ? `${data.overallRank} / ${data.rankedStudents}` : '—'} icon={Trophy} tone="warning" />
        <StatCard
          label="Latest change"
          value={data.improvement === null ? '—' : `${data.improvement > 0 ? '+' : ''}${data.improvement} pts`}
          icon={BarChart3}
          tone={data.improvement !== null && data.improvement < 0 ? 'destructive' : 'success'}
        />
      </div>
      <ChartCard title="Marks progression" description="Student vs class average (%)">
        <ResponsiveContainer>
          <LineChart data={data.progression} margin={{ left: -16 }}>
            <CartesianGrid vertical={false} stroke={chartColors.grid} />
            <XAxis dataKey="title" {...axisProps} tickFormatter={(t: string) => (t.length > 10 ? `${t.slice(0, 9)}…` : t)} />
            <YAxis domain={[0, 100]} {...axisProps} />
            <Tooltip {...tooltipStyle} formatter={(v: number) => `${v}%`} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line dataKey="percentage" name="Student" stroke={chartColors.primary} strokeWidth={2.5} connectNulls />
            <Line dataKey="classAverage" name="Class average" stroke={chartColors.accent} strokeDasharray="5 5" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Examination</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead className="text-right">Score</TableHead>
              <TableHead className="text-right">%</TableHead>
              <TableHead className="text-right">Grade</TableHead>
              <TableHead className="text-right">Rank</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...data.progression].reverse().map((point) => (
              <TableRow key={point.examId}>
                <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(point.examDate)}</TableCell>
                <TableCell className="font-medium">{point.title}</TableCell>
                <TableCell>{point.subject}</TableCell>
                <TableCell className="text-right">{point.score === null ? 'Absent' : `${point.score}/${point.maxMarks}`}</TableCell>
                <TableCell className="text-right">{formatPercent(point.percentage)}</TableCell>
                <TableCell className="text-right">{point.grade ?? '—'}</TableCell>
                <TableCell className="text-right">{point.rank ? `${point.rank}/${point.rankedStudents}` : '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

export function AttendanceTab({ studentId }: { studentId: string }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.studentAttendance(studentId),
    queryFn: () => api.get<StudentAttendance>(`/attendance/students/${studentId}`),
  });
  if (isLoading) return <TableSkeleton />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;
  if (data.records.length === 0) return <EmptyState icon={CalendarCheck} title="No attendance records yet" />;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Attendance rate" value={formatPercent(data.summary.attendanceRate)} icon={CalendarCheck} tone={data.summary.belowThreshold ? 'destructive' : 'success'} />
        <StatCard label="Present" value={data.summary.present} icon={CalendarCheck} tone="success" />
        <StatCard label="Late" value={data.summary.late} icon={CalendarCheck} tone="warning" />
        <StatCard label="Absent" value={data.summary.absent} icon={CalendarCheck} tone="destructive" />
      </div>
      <Card>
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
            {data.records.map((record) => (
              <TableRow key={record.sessionId}>
                <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(record.date)}</TableCell>
                <TableCell>{record.title}</TableCell>
                <TableCell>
                  <StatusBadge status={record.status} />
                </TableCell>
                <TableCell className="text-muted-foreground">{record.note ?? '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

export function AssignmentsTab({ studentId }: { studentId: string }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.studentAssignmentHistory(studentId),
    queryFn: () => api.get<StudentAssignment[]>(`/assignments/students/${studentId}/history`),
  });
  if (isLoading) return <TableSkeleton />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;
  if (data.length === 0) return <EmptyState title="No assignments yet" />;

  return (
    <Card>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Assignment</TableHead>
            <TableHead>Due</TableHead>
            <TableHead>Submitted</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Marks</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((assignment) => (
            <TableRow key={assignment.id}>
              <TableCell className="font-medium">{assignment.title}</TableCell>
              <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(assignment.dueDate)}</TableCell>
              <TableCell className="whitespace-nowrap text-muted-foreground">{assignment.submission ? formatDateTime(assignment.submission.submittedAt) : '—'}</TableCell>
              <TableCell>
                <StatusBadge status={assignment.status} />
              </TableCell>
              <TableCell className="text-right">{assignment.submission?.marks !== undefined ? `${assignment.submission.marks}/${assignment.maxMarks}` : '—'}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

export function PaymentsTab({ studentId }: { studentId: string }) {
  const currency = useCurrency();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.studentAccount(studentId),
    queryFn: () => api.get<StudentAccount>(`/payments/students/${studentId}/account`),
  });
  if (isLoading) return <TableSkeleton />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Total charged" value={formatCurrency(data.totals.totalCharged, currency)} icon={CreditCard} tone="muted" />
        <StatCard label="Paid" value={formatCurrency(data.totals.totalPaid, currency)} icon={CreditCard} tone="success" />
        <StatCard label="Outstanding" value={formatCurrency(data.totals.outstanding, currency)} icon={CreditCard} tone="warning" />
        <StatCard label="Overdue" value={formatCurrency(data.totals.overdue, currency)} icon={CreditCard} tone="destructive" />
      </div>
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fee</TableHead>
              <TableHead>Due</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right">Balance</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.charges.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                  No fees recorded
                </TableCell>
              </TableRow>
            )}
            {data.charges.map((charge) => (
              <TableRow key={charge.id}>
                <TableCell className="font-medium">{charge.description}</TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(charge.dueDate)}</TableCell>
                <TableCell className="text-right">{formatCurrency(charge.amount, currency)}</TableCell>
                <TableCell className="text-right">{formatCurrency(charge.balance, currency)}</TableCell>
                <TableCell>
                  <StatusBadge status={charge.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Paid on</TableHead>
              <TableHead>For</TableHead>
              <TableHead>Method</TableHead>
              <TableHead className="text-right">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.payments.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                  No payments recorded
                </TableCell>
              </TableRow>
            )}
            {data.payments.map((payment) => (
              <TableRow key={payment.id}>
                <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(payment.paidOn)}</TableCell>
                <TableCell>{payment.chargeDescription}</TableCell>
                <TableCell>{humanise(payment.method)}</TableCell>
                <TableCell className="text-right font-medium">{formatCurrency(payment.amount, currency)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
