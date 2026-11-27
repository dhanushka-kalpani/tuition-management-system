import { useEffect, useState, type FormEvent } from 'react';
import { FileChip } from '@/components/file-chip';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api } from '@/services/api-client';
import type { Assignment, SubmissionRow } from '@/types/api';
import { formatDateTime } from '@/utils/format';

interface EvaluateDialogProps {
  assignment: Assignment;
  row: SubmissionRow | null;
  onOpenChange: (open: boolean) => void;
}

/** Marks and feedback for one submission. Re-opening an evaluated submission lets the teacher revise it. */
export function EvaluateDialog({ assignment, row, onOpenChange }: EvaluateDialogProps) {
  const submission = row?.submission ?? null;
  const [marks, setMarks] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    setMarks(submission?.marks !== undefined ? String(submission.marks) : '');
    setFeedback(submission?.feedback ?? '');
  }, [submission]);

  const evaluate = useApiMutation({
    mutationFn: () =>
      api.put(`/assignments/${assignment.id}/submissions/${submission!.id}/evaluation`, {
        marks: Number(marks),
        feedback: feedback.trim() || undefined,
      }),
    invalidate: [['assignments'], ['dashboard']],
    successMessage: 'Evaluation saved – the student has been notified',
    onSuccess: () => onOpenChange(false),
  });

  const value = Number(marks);
  const invalid = marks === '' || Number.isNaN(value) || value < 0 || value > assignment.maxMarks;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    evaluate.mutate();
  };

  return (
    <Dialog open={Boolean(row)} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Evaluate submission</DialogTitle>
          <DialogDescription>
            {row?.fullName} · {row?.studentCode}
          </DialogDescription>
        </DialogHeader>
        {submission && (
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-2 rounded-lg bg-muted/50 p-3 text-sm">
              <p className="text-xs text-muted-foreground">
                Submitted {formatDateTime(submission.submittedAt)}
                {submission.late && <span className="ml-1 font-medium text-warning">(late)</span>}
              </p>
              {submission.comment && <p className="whitespace-pre-wrap">{submission.comment}</p>}
              <div className="flex flex-wrap gap-2">
                {submission.files.map((file) => (
                  <FileChip key={file.fileId} file={file} downloadPath={`/assignments/${assignment.id}/submissions/${submission.id}/files/${file.fileId}`} />
                ))}
              </div>
            </div>
            <FormField label={`Marks (out of ${assignment.maxMarks})`} htmlFor="evaluate-marks" required error={marks !== '' && invalid ? `Enter a value between 0 and ${assignment.maxMarks}` : undefined}>
              <Input id="evaluate-marks" type="number" min={0} max={assignment.maxMarks} step="any" value={marks} onChange={(e) => setMarks(e.target.value)} autoFocus required />
            </FormField>
            <FormField label="Feedback" htmlFor="evaluate-feedback">
              <Textarea id="evaluate-feedback" rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} maxLength={3000} placeholder="What went well, what to improve…" />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={invalid || evaluate.isPending}>
                {evaluate.isPending ? 'Saving…' : 'Save evaluation'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
