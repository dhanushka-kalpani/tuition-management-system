import { FileText, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { FileDropzone } from '@/components/file-dropzone';
import { FormField } from '@/components/form-field';
import { StudentMultiSelect } from '@/components/student-multi-select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api, toFormData } from '@/services/api-client';
import type { Assignment } from '@/types/api';
import { formatFileSize, fromDateTimeLocal, toDateTimeLocal } from '@/utils/format';
import { defaultDueDate } from './assignment-utils';

interface AssignmentFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edit this assignment; omit to create a new one. */
  assignment?: Assignment | null;
  onSaved?: (assignment: Assignment) => void;
}

interface FormState {
  title: string;
  description: string;
  instructions: string;
  dueDate: string;
  maxMarks: string;
  allowLateSubmissions: boolean;
  audience: 'all' | 'selected';
  studentIds: string[];
}

function initialState(assignment?: Assignment | null): FormState {
  if (!assignment) {
    return {
      title: '',
      description: '',
      instructions: '',
      dueDate: toDateTimeLocal(defaultDueDate().toISOString()),
      maxMarks: '100',
      allowLateSubmissions: true,
      audience: 'all',
      studentIds: [],
    };
  }
  return {
    title: assignment.title,
    description: assignment.description,
    instructions: assignment.instructions ?? '',
    dueDate: toDateTimeLocal(assignment.dueDate),
    maxMarks: String(assignment.maxMarks),
    allowLateSubmissions: assignment.allowLateSubmissions,
    audience: assignment.audience,
    studentIds: assignment.studentIds,
  };
}

/** Create or edit an assignment, including reference attachments (multipart field `files`). */
export function AssignmentFormDialog({ open, onOpenChange, assignment, onSaved }: AssignmentFormDialogProps) {
  const [form, setForm] = useState<FormState>(() => initialState(assignment));
  const [files, setFiles] = useState<File[]>([]);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const isEdit = Boolean(assignment);

  useEffect(() => {
    if (!open) return;
    setForm(initialState(assignment));
    setFiles([]);
    setRemovedIds([]);
  }, [open, assignment]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((current) => ({ ...current, [key]: value }));
  const keptAttachments = assignment?.attachments.filter((file) => !removedIds.includes(file.fileId)) ?? [];
  const maxNewFiles = Math.max(0, 5 - keptAttachments.length);

  const save = useApiMutation({
    mutationFn: () => {
      const fields: Record<string, unknown> = {
        title: form.title,
        description: form.description,
        instructions: form.instructions,
        dueDate: fromDateTimeLocal(form.dueDate),
        maxMarks: form.maxMarks,
        allowLateSubmissions: form.allowLateSubmissions,
        audience: form.audience,
        studentIds: form.audience === 'selected' ? form.studentIds : [],
      };
      if (isEdit && removedIds.length) fields.removeAttachmentIds = removedIds;
      const body = toFormData(fields, { files });
      return assignment ? api.upload<Assignment>(`/assignments/${assignment.id}`, body, 'PATCH') : api.upload<Assignment>('/assignments', body);
    },
    invalidate: [['assignments'], ['dashboard']],
    successMessage: isEdit ? 'Assignment updated' : 'Assignment created and students notified',
    onSuccess: (saved) => {
      onOpenChange(false);
      onSaved?.(saved);
    },
  });

  const invalid =
    form.title.trim().length < 2 ||
    !form.description.trim() ||
    !form.dueDate ||
    !(Number(form.maxMarks) > 0) ||
    (form.audience === 'selected' && form.studentIds.length === 0);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit assignment' : 'New assignment'}</DialogTitle>
          <DialogDescription>Students are notified when an assignment is created.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <FormField label="Title" htmlFor="assignment-title" required>
            <Input id="assignment-title" value={form.title} onChange={(e) => set('title', e.target.value)} required maxLength={150} />
          </FormField>
          <FormField label="Description" htmlFor="assignment-description" required>
            <Textarea id="assignment-description" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} required maxLength={5000} />
          </FormField>
          <FormField label="Instructions" htmlFor="assignment-instructions" hint="Optional – formatting, length, how to submit…">
            <Textarea id="assignment-instructions" rows={3} value={form.instructions} onChange={(e) => set('instructions', e.target.value)} maxLength={5000} />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Deadline" htmlFor="assignment-due" required>
              <Input id="assignment-due" type="datetime-local" value={form.dueDate} onChange={(e) => set('dueDate', e.target.value)} required />
            </FormField>
            <FormField label="Maximum marks" htmlFor="assignment-marks" required>
              <Input id="assignment-marks" type="number" min={1} max={1000} step="any" value={form.maxMarks} onChange={(e) => set('maxMarks', e.target.value)} required />
            </FormField>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
            <div>
              <Label htmlFor="assignment-late">Accept late submissions</Label>
              <p className="text-xs text-muted-foreground">Late work is accepted but flagged as late.</p>
            </div>
            <Switch id="assignment-late" checked={form.allowLateSubmissions} onCheckedChange={(checked) => set('allowLateSubmissions', checked)} />
          </div>

          <FormField label="Assign to">
            <Select value={form.audience} onValueChange={(value) => set('audience', value as 'all' | 'selected')}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All students</SelectItem>
                <SelectItem value="selected">Selected students</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          {form.audience === 'selected' && <StudentMultiSelect value={form.studentIds} onChange={(ids) => set('studentIds', ids)} />}

          <FormField label="Reference materials" hint={`Up to ${maxNewFiles} more file(s)`}>
            {keptAttachments.length > 0 && (
              <ul className="mb-2 space-y-1.5">
                {keptAttachments.map((file) => (
                  <li key={file.fileId} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
                    <FileText className="h-4 w-4 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1 truncate">{file.name}</span>
                    <span className="text-xs text-muted-foreground">{formatFileSize(file.size)}</span>
                    <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={() => setRemovedIds((ids) => [...ids, file.fileId])} aria-label={`Remove ${file.name}`}>
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {maxNewFiles > 0 && <FileDropzone files={files} onChange={setFiles} multiple maxFiles={maxNewFiles} />}
          </FormField>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={invalid || save.isPending}>
              {save.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Create assignment'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
