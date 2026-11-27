import { Award, BarChart3, ClipboardList, GraduationCap, Pencil, Plus, Target, Trash2, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/components/chart-card';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { EmptyState, ErrorState, PageSkeleton, TableSkeleton } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api } from '@/services/api-client';
import type { StudentStanding } from '@/types/api';
import { cn } from '@/utils/cn';
import { axisProps, chartColors, tooltipStyle } from '@/utils/chart-theme';
import { capitalise, formatDate, formatPercent } from '@/utils/format';
import { useClassOverview, useSubjects, useTeacherExams } from './api';
import { ExamFormDialog } from './exam-form-dialog';
import { GradeDistributionChart } from './grade-distribution-chart';

const ALL_SUBJECTS = '__all__';

/** Teacher: examinations list and class-wide performance analytics. */
export default function TeacherAcademicsPage() {
  const navigate = useNavigate();
  return (
    <>
      <PageHeader
        title="Academics"
        description="Create examinations, enter marks and analyse class performance."
        actions={
          <ExamFormDialog
            trigger={
              <Button>
                <Plus /> New exam
              </Button>
            }
            onSaved={(exam) => navigate(`/teacher/academics/exams/${exam.id}`)}
          />
        }
      />
      <Tabs defaultValue="exams">
        <TabsList>
          <TabsTrigger value="exams">
            <ClipboardList className="h-4 w-4" /> Examinations
          </TabsTrigger>
          <TabsTrigger value="analytics">
            <BarChart3 className="h-4 w-4" /> Analytics
          </TabsTrigger>
        </TabsList>
        <TabsContent value="exams">
          <ExamsTab />
        </TabsContent>
        <TabsContent value="analytics">
          <AnalyticsTab />
        </TabsContent>
      </Tabs>
    </>
  );
}

function ExamsTab() {
  const navigate = useNavigate();
  const [subject, setSubject] = useState(ALL_SUBJECTS);
  const { data: subjects = [] } = useSubjects();
  const { data: exams, isLoading, error, refetch } = useTeacherExams(subject === ALL_SUBJECTS ? {} : { subject });
  const remove = useApiMutation({
    mutationFn: (id: string) => api.delete(`/academics/exams/${id}`),
    invalidate: [['academics'], ['dashboard']],
    successMessage: 'Exam deleted',
  });

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
        <div className="space-y-1">
          <CardTitle>Examinations</CardTitle>
          <CardDescription>Click an exam to enter or review marks.</CardDescription>
        </div>
        <Select value={subject} onValueChange={setSubject}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="All subjects" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_SUBJECTS}>All subjects</SelectItem>
            {subjects.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <TableSkeleton />
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : !exams?.length ? (
          <EmptyState icon={ClipboardList} title="No examinations yet" description="Create an exam to start recording marks." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Max</TableHead>
                <TableHead className="text-right">Attempted</TableHead>
                <TableHead className="text-right">Average</TableHead>
                <TableHead className="text-right">Pass rate</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {exams.map((exam) => (
                <TableRow key={exam.id} className="cursor-pointer" onClick={() => navigate(`/teacher/academics/exams/${exam.id}`)}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(exam.examDate)}</TableCell>
                  <TableCell className="font-medium">{exam.title}</TableCell>
                  <TableCell>{exam.subject}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{capitalise(exam.type)}</Badge>
                  </TableCell>
                  <TableCell className="text-right">{exam.maxMarks}</TableCell>
                  <TableCell className="text-right">{exam.statistics.attempted}</TableCell>
                  <TableCell className="text-right">{exam.statistics.attempted ? formatPercent(exam.statistics.averagePercentage) : '—'}</TableCell>
                  <TableCell className="text-right">{exam.statistics.attempted ? formatPercent(exam.statistics.passRate) : '—'}</TableCell>
                  <TableCell onClick={(event) => event.stopPropagation()}>
                    <div className="flex justify-end gap-1">
                      <ExamFormDialog
                        exam={exam}
                        trigger={
                          <Button variant="ghost" size="icon" aria-label="Edit exam">
                            <Pencil />
                          </Button>
                        }
                      />
                      <ConfirmDialog
                        title="Delete examination?"
                        description={`"${exam.title}" and all its marks will be permanently deleted.`}
                        confirmLabel="Delete"
                        destructive
                        onConfirm={() => remove.mutateAsync(exam.id)}
                        trigger={
                          <Button variant="ghost" size="icon" aria-label="Delete exam" className="text-destructive hover:text-destructive">
                            <Trash2 />
                          </Button>
                        }
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function AnalyticsTab() {
  const { data, isLoading, error, refetch } = useClassOverview();
  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;
  if (data.totalExams === 0) {
    return <EmptyState icon={BarChart3} title="No analytics yet" description="Analytics appear once exams have marks recorded." />;
  }

  const comparison = data.examComparison.map((exam) => ({ ...exam, highest: exam.highestPercentage ?? 0 }));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Examinations" value={data.totalExams} icon={ClipboardList} />
        <StatCard label="Class average" value={formatPercent(data.overallAverage)} icon={Target} tone="accent" />
        <StatCard label="Pass mark" value={formatPercent(data.passMark, 0)} icon={GraduationCap} tone="success" />
        <StatCard label="Need attention" value={data.needsAttention.length} icon={TriangleAlert} tone={data.needsAttention.length ? 'warning' : 'muted'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Examination comparison" description="Average and highest score per exam (%)" className="lg:col-span-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparison} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={chartColors.grid} strokeDasharray="3 3" />
              <XAxis dataKey="title" {...axisProps} interval={0} tickFormatter={(t: string) => (t.length > 14 ? `${t.slice(0, 13)}…` : t)} />
              <YAxis {...axisProps} domain={[0, 100]} />
              <Tooltip {...tooltipStyle} formatter={(value: number) => formatPercent(value)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="averagePercentage" name="Average %" fill={chartColors.primary} radius={[6, 6, 0, 0]} maxBarSize={36} />
              <Bar dataKey="highest" name="Highest %" fill={chartColors.accent} radius={[6, 6, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Subject-wise performance" description="Average score per subject (%)">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.subjects} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
              <CartesianGrid horizontal={false} stroke={chartColors.grid} strokeDasharray="3 3" />
              <XAxis type="number" {...axisProps} domain={[0, 100]} />
              <YAxis type="category" dataKey="subject" {...axisProps} width={90} />
              <Tooltip {...tooltipStyle} formatter={(value: number) => [formatPercent(value), 'Average']} />
              <Bar dataKey="averagePercentage" fill={chartColors.sky} radius={[0, 6, 6, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Performance distribution" description="All results by grade band">
          <GradeDistributionChart distribution={data.distribution} />
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Student ranking</CardTitle>
            <CardDescription>By average percentage across all exams</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">Rank</TableHead>
                  <TableHead>Student ID</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead className="text-right">Average</TableHead>
                  <TableHead className="text-right">Exams</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rankings.map((standing) => (
                  <TableRow key={standing.studentId}>
                    <TableCell>
                      <RankBadge rank={standing.rank} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">{standing.studentCode}</TableCell>
                    <TableCell>
                      <Link to={`/teacher/students/${standing.studentId}`} className="font-medium hover:text-primary hover:underline">
                        {standing.fullName}
                      </Link>
                    </TableCell>
                    <TableCell className={cn('text-right font-medium', standing.average < data.passMark && 'text-destructive')}>
                      {formatPercent(standing.average)}
                    </TableCell>
                    <TableCell className="text-right">{standing.examsTaken}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <StandingList title="Top performers" icon={Award} tone="success" items={data.topPerformers} empty="No results yet" />
          <StandingList
            title="Needs attention"
            icon={TriangleAlert}
            tone="warning"
            items={data.needsAttention}
            empty="Everyone is above the pass mark"
            description={`Below ${data.passMark}% or among the lowest averages`}
          />
        </div>
      </div>
    </div>
  );
}

function RankBadge({ rank }: { rank: number }) {
  const medal = rank === 1 ? 'bg-warning/20 text-warning' : rank === 2 ? 'bg-muted text-foreground' : rank === 3 ? 'bg-accent/15 text-accent' : 'text-muted-foreground';
  return <span className={cn('inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold', medal)}>{rank}</span>;
}

function StandingList({
  title,
  description,
  icon: Icon,
  tone,
  items,
  empty,
}: {
  title: string;
  description?: string;
  icon: typeof Award;
  tone: 'success' | 'warning';
  items: StudentStanding[];
  empty: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className={cn('h-4 w-4', tone === 'success' ? 'text-success' : 'text-warning')} />
          {title}
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-2">
        {items.length === 0 && <p className="text-sm text-muted-foreground">{empty}</p>}
        {items.map((standing) => (
          <Link
            key={standing.studentId}
            to={`/teacher/students/${standing.studentId}`}
            className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm transition-colors hover:bg-muted/60"
          >
            <span className="min-w-0 truncate font-medium">{standing.fullName}</span>
            <span className={cn('shrink-0 font-semibold', tone === 'success' ? 'text-success' : 'text-warning')}>{formatPercent(standing.average)}</span>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}
