import { useEffect, useState, type FormEvent } from 'react';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api } from '@/services/api-client';
import type { ClassSession } from '@/types/api';
import { fromDateTimeLocal, toDateTimeLocal } from '@/utils/format';
import { nextHour } from './schedule-utils';

interface ClassFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edit this class; omit to schedule a new one. */
  session?: ClassSession | null;
}

interface FormState {
  title: string;
  topic: string;
  description: string;
  startsAt: string;
  endsAt: string;
  location: string;
  meetingUrl: string;
  repeatWeeks: string;
}

function initialState(session?: ClassSession | null): FormState {
  if (session) {
    return {
      title: session.title,
      topic: session.topic ?? '',
      description: session.description ?? '',
      startsAt: toDateTimeLocal(session.startsAt),
      endsAt: toDateTimeLocal(session.endsAt),
      location: session.location ?? '',
      meetingUrl: session.meetingUrl ?? '',
      repeatWeeks: '0',
    };
  }
  const start = nextHour();
  const end = new Date(start.getTime() + 2 * 3600 * 1000);
  return {
    title: '',
    topic: '',
    description: '',
    startsAt: toDateTimeLocal(start.toISOString()),
    endsAt: toDateTimeLocal(end.toISOString()),
    location: '',
    meetingUrl: '',
    repeatWeeks: '0',
  };
}

/** Schedule a class (optionally repeating weekly) or edit an existing one. */
export function ClassFormDialog({ open, onOpenChange, session }: ClassFormDialogProps) {
  const [form, setForm] = useState<FormState>(() => initialState(session));
  const isEdit = Boolean(session);

  useEffect(() => {
    if (open) setForm(initialState(session));
  }, [open, session]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((current) => ({ ...current, [key]: value }));

  const save = useApiMutation({
    mutationFn: (): Promise<unknown> => {
      const body = {
        title: form.title,
        topic: form.topic,
        description: form.description,
        startsAt: fromDateTimeLocal(form.startsAt),
        endsAt: fromDateTimeLocal(form.endsAt),
        location: form.location,
        meetingUrl: form.meetingUrl,
      };
      return session
        ? api.patch<ClassSession>(`/scheduling/classes/${session.id}`, body)
        : api.post<ClassSession[]>('/scheduling/classes', { ...body, repeatWeeks: Number(form.repeatWeeks) || 0 });
    },
    invalidate: [['scheduling'], ['dashboard']],
    successMessage: isEdit ? 'Class updated' : 'Class scheduled – students have been notified',
    onSuccess: () => onOpenChange(false),
  });

  const endBeforeStart = Boolean(form.startsAt && form.endsAt) && new Date(form.endsAt) <= new Date(form.startsAt);
  const invalid = form.title.trim().length < 2 || !form.startsAt || !form.endsAt || endBeforeStart;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit class' : 'Schedule a class'}</DialogTitle>
          <DialogDescription>{isEdit ? 'Students are notified if the time changes.' : 'Students are notified about new classes.'}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <FormField label="Title" htmlFor="class-title" required>
            <Input id="class-title" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Saturday Theory Class" required maxLength={150} />
          </FormField>
          <FormField label="Topic" htmlFor="class-topic">
            <Input id="class-topic" value={form.topic} onChange={(e) => set('topic', e.target.value)} maxLength={150} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Starts" htmlFor="class-start" required>
              <Input id="class-start" type="datetime-local" value={form.startsAt} onChange={(e) => set('startsAt', e.target.value)} required />
            </FormField>
            <FormField label="Ends" htmlFor="class-end" required error={endBeforeStart ? 'End time must be after the start' : undefined}>
              <Input id="class-end" type="datetime-local" value={form.endsAt} onChange={(e) => set('endsAt', e.target.value)} required />
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Location" htmlFor="class-location">
              <Input id="class-location" value={form.location} onChange={(e) => set('location', e.target.value)} placeholder="Main hall" maxLength={150} />
            </FormField>
            <FormField label="Meeting link" htmlFor="class-url">
              <Input id="class-url" type="url" value={form.meetingUrl} onChange={(e) => set('meetingUrl', e.target.value)} placeholder="https://meet.google.com/…" />
            </FormField>
          </div>
          <FormField label="Description" htmlFor="class-description">
            <Textarea id="class-description" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} maxLength={2000} />
          </FormField>
          {!isEdit && (
            <FormField label="Repeat weekly" htmlFor="class-repeat" hint="Number of additional weekly classes to create (0 = one-off).">
              <Input id="class-repeat" type="number" min={0} max={52} value={form.repeatWeeks} onChange={(e) => set('repeatWeeks', e.target.value)} className="sm:w-32" />
            </FormField>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={invalid || save.isPending}>
              {save.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Schedule'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
