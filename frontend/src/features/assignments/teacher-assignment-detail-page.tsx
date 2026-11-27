import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarClock, CheckCircle2, ClipboardCheck, Clock, Pencil, Trash2, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { FileChip } from '@/components/file-chip';
import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/states';
import { StatusBadge } from '@/components/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { Assignment, SubmissionRow, SubmissionStatus } from '@/types/api';
import { formatDateTime } from '@/utils/format';
import { AssignmentFormDialog } from './assignment-form-dialog';
import { dueInfo } from './assignment-utils';
import { EvaluateDialog } from './evaluate-dialog';

type Filter = 'all' | SubmissionStatus;
const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'late', label: 'Late' },
  { value: 'evaluated', label: 'Evaluated' },
];

/** One assignment for the teacher: details, every assigned student's status and evaluation. */
export default function TeacherAssignmentDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('all');
  const [editOpen, setEditOpen] = useState(false);
  const [evaluating, setEvaluating] = useState<SubmissionRow | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.assignmentSubmissions(id),
    queryFn: () => api.get<{ assignment: Assignment; rows: SubmissionRow[] }>(`/assignments/${id}/submissions`),
    enabled: Boolean(id),
  });

  const remove = useApiMutation({
    mutationFn: () => api.delete(`/assignments/${id}`),
    invalidate: [['assignments'], ['dashboard']],
    successMessage: 'Assignment deleted',
    onSuccess: () => navigate('/teacher/assignments', { replace: true }),
  });

  const counts = useMemo(() => {
    const rows = data?.rows ?? [];
    const by = (status: SubmissionStatus) => rows.filter((r) => r.status === status).length;
    return { all: rows.length, pending: by('pending'), submitted: by('submitted'), late: by('late'), evaluated: by('evaluated') };
  }, [data]);

  if (isLoading) return <PageSkeleton stats={4} />;
  if (error || !data) return <ErrorState error={error ?? new Error('Assignment not found')} onRetry={() => refetch()} />;

  const { assignment, rows } = data;
  const due = dueInfo(assignment.dueDate);
  const visibleRows = filter === 'all' ? rows : rows.filter((row) => row.status === filter);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link to="/teacher/assignments" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Assignments
          </Link>
        }
        title={assignment.title}
        description={`Due ${formatDateTime(assignment.dueDate)} · ${assignment.maxMarks} marks`}
        actions={
          <>
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil /> Edit
            </Button>
            <ConfirmDialog
              trigger={
                <Button variant="outline" className="text-destructive hover:text-destructive">
                  <Trash2 /> Delete
                </Button>
              }
              title="Delete assignment?"
              description="This permanently removes the assignment, all submissions and their files."
              confirmLabel="Delete"
              destructive
              onConfirm={() => remove.mutateAsync()}
            />
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Assigned" value={counts.all} icon={Users} />
        <StatCard label="Not submitted" value={counts.pending} icon={Clock} tone="muted" />
        <StatCard label="Awaiting evaluation" value={counts.submitted + counts.late} icon={ClipboardCheck} tone="warning" />
        <StatCard label="Evaluated" value={counts.evaluated} icon={CheckCircle2} tone="success" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="flex flex-wrap gap-2">
            <Badge variant={due.overdue ? 'secondary' : due.soon ? 'warning' : 'default'}>
              <CalendarClock className="h-3 w-3" /> {due.label}
            </Badge>
            <Badge variant={assignment.allowLateSubmissions ? 'accent' : 'secondary'}>
              {assignment.allowLateSubmissions ? 'Late submissions accepted' : 'No late submissions'}
            </Badge>
            <Badge variant="outline">{assignment.audience === 'all' ? 'All students' : `${assignment.studentIds.length} selected students`}</Badge>
          </div>
          <p className="whitespace-pre-wrap">{assignment.description}</p>
          {assignment.instructions && (
            <div className="rounded-lg bg-muted/50 p-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Instructions</p>
              <p className="whitespace-pre-wrap">{assignment.instructions}</p>
            </div>
          )}
          {assignment.attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {assignment.attachments.map((file) => (
                <FileChip key={file.fileId} file={file} downloadPath={`/assignments/${assignment.id}/attachments/${file.fileId}`} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between sm:space-y-0">
          <CardTitle>Submissions</CardTitle>
          <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)}>
            <TabsList>
              {FILTERS.map((option) => (
                <TabsTrigger key={option.value} value={option.value}>
                  {option.label}
                  <span className="text-xs text-muted-foreground">{counts[option.value]}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent className="p-0 sm:p-5 sm:pt-0">
          {visibleRows.length === 0 ? (
            <EmptyState className="m-5 sm:m-0" title="No students in this category" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead>Files &amp; comment</TableHead>
                  <TableHead className="text-right">Marks</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleRows.map((row) => {
                  const submission = row.submission;
                  return (
                    <TableRow key={row.studentId}>
                      <TableCell>
                        <p className="font-medium">{row.fullName}</p>
                        <p className="text-xs text-muted-foreground">{row.studentCode}</p>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={row.status} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{submission ? formatDateTime(submission.submittedAt) : '—'}</TableCell>
                      <TableCell className="max-w-xs">
                        {submission ? (
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap gap-1.5">
                              {submission.files.map((file) => (
                                <FileChip key={file.fileId} file={file} downloadPath={`/assignments/${assignment.id}/submissions/${submission.id}/files/${file.fileId}`} />
                              ))}
                            </div>
                            {submission.comment && <p className="line-clamp-2 text-xs text-muted-foreground">“{submission.comment}”</p>}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right font-medium">
                        {submission?.marks !== undefined ? `${submission.marks}/${assignment.maxMarks}` : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        {submission && (
                          <Button size="sm" variant={submission.evaluatedAt ? 'outline' : 'default'} onClick={() => setEvaluating(row)}>
                            {submission.evaluatedAt ? 'Revise' : 'Evaluate'}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AssignmentFormDialog open={editOpen} onOpenChange={setEditOpen} assignment={assignment} />
      <EvaluateDialog assignment={assignment} row={evaluating} onOpenChange={(open) => !open && setEvaluating(null)} />
    </div>
  );
}
