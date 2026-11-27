import { ArrowLeft, CalendarDays, Pencil, Percent, Save, Sigma, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ChartCard } from '@/components/chart-card';
import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api } from '@/services/api-client';
import type { ExamResultRow } from '@/types/api';
import { cn } from '@/utils/cn';
import { capitalise, formatDate, formatPercent } from '@/utils/format';
import { useExamResults, type MarkEntry } from './api';
import { ExamFormDialog } from './exam-form-dialog';
import { GradeDistributionChart } from './grade-distribution-chart';

interface DraftMark {
  score: string;
  absent: boolean;
  remarks: string;
}

const draftFrom = (row: ExamResultRow): DraftMark => ({
  score: row.score === null ? '' : String(row.score),
  absent: row.recorded && row.score === null,
  remarks: row.remarks ?? '',
});

/** Teacher: exam statistics plus an editable marks-entry sheet. */
export default function ExamDetailPage() {
  const { id = '' } = useParams();
  const { data, isLoading, error, refetch } = useExamResults(id);
  const [drafts, setDrafts] = useState<Record<string, DraftMark>>({});

  // Reset the editable sheet whenever fresh results arrive from the server.
  useEffect(() => {
    if (data) setDrafts(Object.fromEntries(data.results.map((row) => [row.studentId, draftFrom(row)])));
  }, [data]);

  const dirty = useMemo(
    () => (data ? data.results.some((row) => JSON.stringify(draftFrom(row)) !== JSON.stringify(drafts[row.studentId])) : false),
    [data, drafts],
  );

  const save = useApiMutation({
    mutationFn: (entries: MarkEntry[]) => api.put(`/academics/exams/${id}/marks`, { entries }),
    invalidate: [['academics'], ['dashboard']],
    successMessage: 'Marks saved',
  });

  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;
  const { exam, statistics, results } = data;

  const update = (studentId: string, changes: Partial<DraftMark>) =>
    setDrafts((current) => ({ ...current, [studentId]: { ...current[studentId], ...changes } }));

  const submit = () => {
    const entries: MarkEntry[] = [];
    for (const row of results) {
      const draft = drafts[row.studentId];
      if (!draft) continue;
      const remarks = draft.remarks.trim() || undefined;
      if (draft.absent) {
        entries.push({ studentId: row.studentId, score: null, remarks });
        continue;
      }
      if (draft.score.trim() === '') continue; // nothing entered – leave as is
      const score = Number(draft.score);
      if (!Number.isFinite(score) || score < 0 || score > exam.maxMarks) {
        toast.error(`${row.fullName}: score must be between 0 and ${exam.maxMarks}`);
        return;
      }
      entries.push({ studentId: row.studentId, score, remarks });
    }
    if (entries.length === 0) {
      toast.info('Enter at least one score before saving');
      return;
    }
    save.mutate(entries);
  };

  const hasResults = statistics.attempted > 0;

  return (
    <>
      <PageHeader
        eyebrow={
          <Link to="/teacher/academics" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Academics
          </Link>
        }
        title={exam.title}
        description={`${exam.subject} · ${capitalise(exam.type)} · ${formatDate(exam.examDate)} · out of ${exam.maxMarks}`}
        actions={
          <ExamFormDialog
            exam={exam}
            trigger={
              <Button variant="outline">
                <Pencil /> Edit exam
              </Button>
            }
          />
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Average" value={hasResults ? statistics.average : '—'} hint={hasResults ? formatPercent(statistics.averagePercentage) : undefined} icon={Sigma} />
        <StatCard label="Highest" value={statistics.highest ?? '—'} icon={TrendingUp} tone="success" />
        <StatCard label="Lowest" value={statistics.lowest ?? '—'} icon={TrendingDown} tone="destructive" />
        <StatCard label="Median" value={statistics.median ?? '—'} icon={CalendarDays} tone="accent" />
        <StatCard label="Pass rate" value={hasResults ? formatPercent(statistics.passRate) : '—'} hint={`${statistics.passCount} passed`} icon={Percent} tone="warning" />
        <StatCard label="Attempted" value={statistics.attempted} hint={`${statistics.absent} absent`} icon={Users} tone="muted" />
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
            <div className="space-y-1">
              <CardTitle>Marks entry</CardTitle>
              <CardDescription>Leave a score blank to skip a student. Toggle “Absent” to record an absence.</CardDescription>
            </div>
            <Button onClick={submit} disabled={save.isPending || !dirty}>
              <Save /> {save.isPending ? 'Saving…' : 'Save marks'}
            </Button>
          </CardHeader>
          <CardContent>
            {results.length === 0 ? (
              <EmptyState icon={Users} title="No active students" description="Register students before entering marks." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead className="w-28">Score</TableHead>
                    <TableHead className="w-20">Absent</TableHead>
                    <TableHead className="min-w-40">Remarks</TableHead>
                    <TableHead className="text-right">%</TableHead>
                    <TableHead className="text-right">Grade</TableHead>
                    <TableHead className="text-right">Rank</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {results.map((row) => {
                    const draft = drafts[row.studentId] ?? draftFrom(row);
                    const outOfRange = draft.score !== '' && (Number(draft.score) > exam.maxMarks || Number(draft.score) < 0);
                    return (
                      <TableRow key={row.studentId}>
                        <TableCell>
                          <p className="font-medium">{row.fullName}</p>
                          <p className="text-xs text-muted-foreground">{row.studentCode}</p>
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            max={exam.maxMarks}
                            step="any"
                            value={draft.absent ? '' : draft.score}
                            disabled={draft.absent}
                            onChange={(e) => update(row.studentId, { score: e.target.value })}
                            className={cn('h-9 w-24', outOfRange && 'border-destructive focus-visible:ring-destructive')}
                            aria-label={`Score for ${row.fullName}`}
                            placeholder={`/ ${exam.maxMarks}`}
                          />
                        </TableCell>
                        <TableCell>
                          <Switch checked={draft.absent} onCheckedChange={(checked) => update(row.studentId, { absent: checked })} aria-label={`${row.fullName} absent`} />
                        </TableCell>
                        <TableCell>
                          <Input value={draft.remarks} onChange={(e) => update(row.studentId, { remarks: e.target.value })} className="h-9" placeholder="Optional" maxLength={300} />
                        </TableCell>
                        <TableCell className="text-right">{row.percentage === null ? '—' : formatPercent(row.percentage)}</TableCell>
                        <TableCell className="text-right">
                          {row.grade ? <Badge variant={row.grade === 'F' ? 'destructive' : row.grade === 'A' ? 'success' : 'secondary'}>{row.grade}</Badge> : row.recorded ? <Badge variant="secondary">Absent</Badge> : '—'}
                        </TableCell>
                        <TableCell className="text-right font-medium">{row.rank ?? '—'}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <ChartCard title="Grade distribution" description={hasResults ? `${statistics.attempted} results` : 'No results yet'}>
          {hasResults ? <GradeDistributionChart distribution={statistics.distribution} /> : <EmptyState title="No marks yet" className="h-full" />}
        </ChartCard>
      </div>
    </>
  );
}
