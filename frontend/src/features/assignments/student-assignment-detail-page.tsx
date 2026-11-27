import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, CalendarClock, CheckCircle2, Send, Upload } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FileChip } from '@/components/file-chip';
import { FileDropzone } from '@/components/file-dropzone';
import { FormField } from '@/components/form-field';
import { PageHeader } from '@/components/page-header';
import { ErrorState, PageSkeleton } from '@/components/states';
import { StatusBadge } from '@/components/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api, toFormData } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { StudentAssignment, Submission } from '@/types/api';
import { formatDateTime } from '@/utils/format';
import { dueInfo } from './assignment-utils';

/** One assignment for a student: brief, attachments and the submission panel. */
export default function StudentAssignmentDetailPage() {
  const { id = '' } = useParams();
  const { data: assignment, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.assignment(id),
    queryFn: () => api.get<StudentAssignment>(`/assignments/${id}`),
    enabled: Boolean(id),
  });

  if (isLoading) return <PageSkeleton stats={0} />;
  if (error || !assignment) return <ErrorState error={error ?? new Error('Assignment not found')} onRetry={() => refetch()} />;

  const due = dueInfo(assignment.dueDate);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link to="/student/assignments" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Assignments
          </Link>
        }
        title={assignment.title}
        description={`Due ${formatDateTime(assignment.dueDate)} · ${assignment.maxMarks} marks`}
        actions={<StatusBadge status={assignment.status} />}
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Assignment brief</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2">
              <Badge variant={due.overdue ? 'destructive' : due.soon ? 'warning' : 'default'}>
                <CalendarClock className="h-3 w-3" /> {due.label}
              </Badge>
              <Badge variant={assignment.allowLateSubmissions ? 'accent' : 'secondary'}>
                {assignment.allowLateSubmissions ? 'Late submissions accepted' : 'No late submissions'}
              </Badge>
            </div>
            <p className="whitespace-pre-wrap">{assignment.description}</p>
            {assignment.instructions && (
              <div className="rounded-lg bg-muted/50 p-3">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Instructions</p>
                <p className="whitespace-pre-wrap">{assignment.instructions}</p>
              </div>
            )}
            {assignment.attachments.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Reference materials</p>
                <div className="flex flex-wrap gap-2">
                  {assignment.attachments.map((file) => (
                    <FileChip key={file.fileId} file={file} downloadPath={`/assignments/${assignment.id}/attachments/${file.fileId}`} />
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="lg:col-span-2">
          <SubmissionPanel assignment={assignment} />
        </div>
      </div>
    </div>
  );
}

/** Shows the evaluation, the current submission, or the upload form – depending on state. */
function SubmissionPanel({ assignment }: { assignment: StudentAssignment }) {
  const submission = assignment.submission;
  const [resubmitting, setResubmitting] = useState(false);
  const due = dueInfo(assignment.dueDate);
  const closed = due.overdue && !assignment.allowLateSubmissions;

  if (assignment.status === 'evaluated' && submission) {
    return (
      <Card className="border-success/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-success" /> Evaluated
          </CardTitle>
          <CardDescription>Evaluated {submission.evaluatedAt ? formatDateTime(submission.evaluatedAt) : ''}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl bg-success/10 p-4 text-center">
            <p className="text-3xl font-semibold text-success">
              {submission.marks}
              <span className="text-lg text-muted-foreground">/{assignment.maxMarks}</span>
            </p>
            <p className="text-xs text-muted-foreground">{Math.round(((submission.marks ?? 0) / assignment.maxMarks) * 100)}%</p>
          </div>
          {submission.feedback && (
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Teacher feedback</p>
              <p className="whitespace-pre-wrap text-sm">{submission.feedback}</p>
            </div>
          )}
          <SubmittedWork assignmentId={assignment.id} submission={submission} />
        </CardContent>
      </Card>
    );
  }

  if (submission && !resubmitting) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Your submission</CardTitle>
          <CardDescription>Awaiting evaluation. You can resubmit until your teacher evaluates it.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <SubmittedWork assignmentId={assignment.id} submission={submission} />
          <Button variant="outline" className="w-full" onClick={() => setResubmitting(true)} disabled={closed}>
            <Upload /> Resubmit
          </Button>
          {closed && <p className="text-center text-xs text-muted-foreground">The deadline has passed and resubmissions are closed.</p>}
        </CardContent>
      </Card>
    );
  }

  return <SubmitForm assignment={assignment} closed={closed} onDone={() => setResubmitting(false)} onCancel={submission ? () => setResubmitting(false) : undefined} />;
}

function SubmittedWork({ assignmentId, submission }: { assignmentId: string; submission: Submission }) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Submitted {formatDateTime(submission.submittedAt)}
        {submission.late && <span className="ml-1 font-medium text-warning">(late)</span>}
      </p>
      {submission.files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {submission.files.map((file) => (
            <FileChip key={file.fileId} file={file} downloadPath={`/assignments/${assignmentId}/submissions/${submission.id}/files/${file.fileId}`} />
          ))}
        </div>
      )}
      {submission.comment && <p className="whitespace-pre-wrap rounded-lg bg-muted/50 p-3 text-sm">{submission.comment}</p>}
    </div>
  );
}

function SubmitForm({ assignment, closed, onDone, onCancel }: { assignment: StudentAssignment; closed: boolean; onDone: () => void; onCancel?: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [comment, setComment] = useState('');
  const late = dueInfo(assignment.dueDate).overdue;

  const submit = useApiMutation({
    mutationFn: () => api.upload(`/assignments/${assignment.id}/submissions`, toFormData({ comment: comment.trim() || undefined }, { files })),
    invalidate: [['assignments'], ['dashboard']],
    successMessage: 'Assignment submitted',
    onSuccess: () => {
      setFiles([]);
      setComment('');
      onDone();
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit.mutate();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{onCancel ? 'Resubmit work' : 'Submit your work'}</CardTitle>
        <CardDescription>{onCancel ? 'Your new files replace the previous submission.' : 'Upload your files and add an optional comment.'}</CardDescription>
      </CardHeader>
      <CardContent>
        {closed ? (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <p>The deadline has passed and this assignment does not accept late submissions. Contact your teacher if you need help.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {late && (
              <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <p>The deadline has passed. Your submission will be marked as late.</p>
              </div>
            )}
            <FileDropzone files={files} onChange={setFiles} multiple maxFiles={5} />
            <FormField label="Comment" htmlFor="submission-comment">
              <Textarea id="submission-comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} placeholder="Anything your teacher should know…" />
            </FormField>
            <div className="flex gap-2">
              {onCancel && (
                <Button type="button" variant="outline" onClick={onCancel}>
                  Cancel
                </Button>
              )}
              <Button type="submit" className="flex-1" disabled={submit.isPending || (files.length === 0 && !comment.trim())}>
                <Send /> {submit.isPending ? 'Submitting…' : 'Submit'}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
