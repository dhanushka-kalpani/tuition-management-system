import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api } from '@/services/api-client';
import type { Exam, ExamType } from '@/types/api';
import { todayKey } from '@/utils/format';
import { EXAM_TYPES, type ExamInput } from './api';

interface ExamFormDialogProps {
  trigger: ReactNode;
  /** When provided the dialog edits this exam; otherwise it creates a new one. */
  exam?: Exam;
  onSaved?: (exam: Exam) => void;
}

const emptyForm = (): ExamInput => ({ title: '', subject: '', type: 'exam', examDate: todayKey(), maxMarks: 100, description: '' });

/** Create / edit an examination. */
export function ExamFormDialog({ trigger, exam, onSaved }: ExamFormDialogProps) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<ExamInput>(emptyForm);

  useEffect(() => {
    if (!open) return;
    setForm(
      exam
        ? { title: exam.title, subject: exam.subject, type: exam.type, examDate: exam.examDate, maxMarks: exam.maxMarks, description: exam.description ?? '' }
        : emptyForm(),
    );
  }, [open, exam]);

  const save = useApiMutation({
    mutationFn: (input: ExamInput) => (exam ? api.patch<Exam>(`/academics/exams/${exam.id}`, input) : api.post<Exam>('/academics/exams', input)),
    invalidate: [['academics'], ['dashboard']],
    successMessage: exam ? 'Exam updated' : 'Exam created',
    onSuccess: (saved) => {
      setOpen(false);
      onSaved?.(saved);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ ...form, description: form.description?.trim() || undefined, maxMarks: Number(form.maxMarks) });
  };
  const set = <K extends keyof ExamInput>(key: K, value: ExamInput[K]) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{exam ? 'Edit examination' : 'New examination'}</DialogTitle>
          <DialogDescription>Marks can be entered after the exam is created.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <FormField label="Title" htmlFor="exam-title" required>
            <Input id="exam-title" value={form.title} onChange={(e) => set('title', e.target.value)} required minLength={2} placeholder="Term Test 1" />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Subject" htmlFor="exam-subject" required>
              <Input id="exam-subject" value={form.subject} onChange={(e) => set('subject', e.target.value)} required placeholder="Mathematics" />
            </FormField>
            <FormField label="Type">
              <Select value={form.type} onValueChange={(value) => set('type', value as ExamType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXAM_TYPES.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Date" htmlFor="exam-date" required>
              <Input id="exam-date" type="date" value={form.examDate} onChange={(e) => set('examDate', e.target.value)} required />
            </FormField>
            <FormField label="Maximum marks" htmlFor="exam-max" required>
              <Input id="exam-max" type="number" min={1} max={1000} step="any" value={form.maxMarks} onChange={(e) => set('maxMarks', Number(e.target.value))} required />
            </FormField>
          </div>
          <FormField label="Description" htmlFor="exam-description">
            <Textarea id="exam-description" value={form.description} onChange={(e) => set('description', e.target.value)} rows={3} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : exam ? 'Save changes' : 'Create exam'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
