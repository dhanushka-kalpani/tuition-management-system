import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { useStudentOptions } from '@/hooks/use-student-options';
import { api } from '@/services/api-client';
import type { AttendanceSessionDetail } from '@/types/api';
import { formatDate, todayKey } from '@/utils/format';

/**
 * Creates an attendance session with every active student pre-marked as present,
 * then opens the marking page so the teacher only has to change exceptions.
 */
export function NewSessionDialog() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(todayKey());
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const { data: students = [] } = useStudentOptions(open);
  const active = students.filter((s) => s.status === 'active');

  const create = useApiMutation({
    mutationFn: () =>
      api.post<AttendanceSessionDetail>('/attendance/sessions', {
        date,
        title: title.trim() || `Class – ${formatDate(date)}`,
        notes: notes.trim() || undefined,
        records: active.map((student) => ({ studentId: student.id, status: 'present' })),
      }),
    invalidate: [['attendance'], ['dashboard']],
    successMessage: 'Session created',
    onSuccess: (session) => {
      setOpen(false);
      setTitle('');
      setNotes('');
      navigate(`/teacher/attendance/${session.id}`);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus /> New session
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New attendance session</DialogTitle>
          <DialogDescription>
            All {active.length} active students start as present — you only need to mark absences and late arrivals.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Date" htmlFor="session-date" required>
              <Input id="session-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </FormField>
            <FormField label="Title" htmlFor="session-title" hint="Defaults to the date">
              <Input id="session-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Saturday theory class" maxLength={150} />
            </FormField>
          </div>
          <FormField label="Notes" htmlFor="session-notes">
            <Textarea id="session-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={500} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Creating…' : 'Create & mark'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
