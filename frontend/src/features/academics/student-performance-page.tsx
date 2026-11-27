import { ArrowDownRight, ArrowUpRight, Award, BookOpen, Minus, Target, Trophy } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/components/chart-card';
import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/contexts/auth-context';
import type { ProgressPoint } from '@/types/api';
import { cn } from '@/utils/cn';
import { axisProps, chartColors, tooltipStyle } from '@/utils/chart-theme';
import { formatDate, formatPercent } from '@/utils/format';
import { useStudentExams, useStudentPerformance } from './api';

/** Student: personal marks, progression, subject-wise performance and exam history. */
export default function StudentPerformancePage() {
  const { user } = useAuth();
  const performance = useStudentPerformance(user?.userId);
  const exams = useStudentExams();

  if (performance.isLoading || exams.isLoading) return <PageSkeleton />;
  if (performance.error || !performance.data) return <ErrorState error={performance.error} onRetry={performance.refetch} />;
  const data = performance.data;

  if (data.progression.length === 0) {
    return (
      <>
        <PageHeader title="My Progress" description="Your examination results and progress over time." />
        <EmptyState icon={BookOpen} title="No results yet" description="Your marks will appear here once your teacher publishes them." />
      </>
    );
  }

  const attempted = data.progression.filter((point) => point.percentage !== null);
  const chartData = attempted.map((point) => ({ name: point.title, date: point.examDate, student: point.percentage, classAverage: point.classAverage }));
  const improvement = data.improvement;

  return (
    <>
      <PageHeader title="My Progress" description="Your examination results and progress over time." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Overall average" value={formatPercent(data.overallAverage)} icon={Target} />
        <StatCard
          label="Class rank"
          value={data.overallRank ? `${data.overallRank} of ${data.rankedStudents}` : '—'}
          icon={Trophy}
          tone="warning"
          hint={data.averageRank ? `Average exam rank ${data.averageRank}` : undefined}
        />
        <StatCard label="Exams taken" value={data.examsTaken} icon={BookOpen} tone="accent" hint={data.best ? `Best: ${data.best.title}` : undefined} />
        <StatCard
          label="Latest change"
          value={<ImprovementValue value={improvement} />}
          icon={improvement !== null && improvement < 0 ? ArrowDownRight : ArrowUpRight}
          tone={improvement === null ? 'muted' : improvement >= 0 ? 'success' : 'destructive'}
          hint="vs previous exam (percentage points)"
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <ChartCard title="Marks progression" description="Your score compared with the class average (%)" className="lg:col-span-2" height={280}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={chartColors.grid} strokeDasharray="3 3" />
              <XAxis dataKey="name" {...axisProps} tickFormatter={(t: string) => (t.length > 12 ? `${t.slice(0, 11)}…` : t)} />
              <YAxis {...axisProps} domain={[0, 100]} />
              <Tooltip {...tooltipStyle} formatter={(value: number) => formatPercent(value)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="student" name="My score" stroke={chartColors.primary} strokeWidth={2.5} dot={{ r: 4 }} activeDot={{ r: 6 }} />
              <Line type="monotone" dataKey="classAverage" name="Class average" stroke={chartColors.accent} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <LatestComparison latest={data.latest} previous={data.previous} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <ChartCard title="Subject-wise performance" description="Your average per subject (%)">
          {data.subjects.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.subjects} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={chartColors.grid} strokeDasharray="3 3" />
                <XAxis dataKey="subject" {...axisProps} />
                <YAxis {...axisProps} domain={[0, 100]} />
                <Tooltip {...tooltipStyle} formatter={(value: number) => [formatPercent(value), 'Average']} />
                <Bar dataKey="average" fill={chartColors.primary} radius={[6, 6, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState title="No subject data" className="h-full" />
          )}
        </ChartCard>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Examination history</CardTitle>
            <CardDescription>All your recorded results, newest first</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Exam</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead className="text-right">Score</TableHead>
                  <TableHead className="text-right">%</TableHead>
                  <TableHead className="text-right">Grade</TableHead>
                  <TableHead className="text-right">Rank</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...data.progression].reverse().map((point) => {
                  const remarks = exams.data?.find((exam) => exam.id === point.examId)?.remarks;
                  return (
                    <TableRow key={point.examId}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(point.examDate)}</TableCell>
                      <TableCell>
                        <p className="font-medium">{point.title}</p>
                        {remarks && <p className="text-xs text-muted-foreground">“{remarks}”</p>}
                      </TableCell>
                      <TableCell>{point.subject}</TableCell>
                      <TableCell className="whitespace-nowrap text-right">{point.score === null ? <Badge variant="secondary">Absent</Badge> : `${point.score}/${point.maxMarks}`}</TableCell>
                      <TableCell className="text-right">{formatPercent(point.percentage)}</TableCell>
                      <TableCell className="text-right">{point.grade ? <GradeBadge grade={point.grade} /> : '—'}</TableCell>
                      <TableCell className="whitespace-nowrap text-right">{point.rank ? `${point.rank}/${point.rankedStudents}` : '—'}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function ImprovementValue({ value }: { value: number | null }) {
  if (value === null) return <>—</>;
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  return (
    <span className={cn('inline-flex items-center gap-1', value > 0 ? 'text-success' : value < 0 ? 'text-destructive' : '')}>
      <Icon className="h-5 w-5" />
      {value > 0 ? '+' : ''}
      {value} pts
    </span>
  );
}

function GradeBadge({ grade }: { grade: string }) {
  return <Badge variant={grade === 'A' ? 'success' : grade === 'F' ? 'destructive' : grade === 'S' ? 'warning' : 'default'}>{grade}</Badge>;
}

/** Side-by-side comparison of the two most recent attempted exams. */
function LatestComparison({ latest, previous }: { latest: ProgressPoint | null; previous: ProgressPoint | null }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Award className="h-4 w-4 text-primary" /> Latest vs previous
        </CardTitle>
        <CardDescription>How your most recent result compares</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {[
          { label: 'Latest', point: latest },
          { label: 'Previous', point: previous },
        ].map(({ label, point }) => (
          <div key={label} className="rounded-lg border p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
            {point ? (
              <div className="mt-1 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{point.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {point.subject} · class avg {formatPercent(point.classAverage)}
                  </p>
                </div>
                <p className="shrink-0 text-2xl font-semibold">{formatPercent(point.percentage)}</p>
              </div>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">Not available yet</p>
            )}
          </div>
        ))}
        {latest && previous && (
          <p className="text-sm text-muted-foreground">
            {latest.percentage! >= previous.percentage! ? 'Great work — you improved or held steady.' : 'A small dip — review the topics from your latest exam.'}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
