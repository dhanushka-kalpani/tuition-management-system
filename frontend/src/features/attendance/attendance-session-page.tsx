import { ArrowLeft, CheckCheck, Pencil, Save, UserPlus, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormField } from '@/components/form-field';
import { PageHeader } from '@/components/page-header';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { useStudentOptions } from '@/hooks/use-student-options';
import { api } from '@/services/api-client';
import type { AttendanceSessionDetail, AttendanceStatus } from '@/types/api';
import { cn } from '@/utils/cn';
import { formatDate, formatPercent } from '@/utils/format';
import { STATUS_STYLES, useAttendanceSession, type RecordInput } from './api';

interface DraftRecord {
  fullName: string;
  status: AttendanceStatus;
  note: string;
}

const STATUSES: AttendanceStatus[] = ['present', 'late', 'absent'];

/** Teacher: mark Present / Late / Absent for each student in one session. */
export default function AttendanceSessionPage() {
  const { id = '' } = useParams();
  const { data: session, isLoading, error, refetch } = useAttendanceSession(id);
  const { data: students = [] } = useStudentOptions();
  const [drafts, setDrafts] = useState<Record<string, DraftRecord>>({});

  useEffect(() => {
    if (!session) return;
    setDrafts(Object.fromEntries(session.records.map((r) => [r.studentId, { fullName: r.fullName, status: r.status, note: r.note ?? '' }])));
  }, [session]);

  const missing = useMemo(() => students.filter((s) => s.status === 'active' && !drafts[s.id]), [students, drafts]);
  const counts = useMemo(() => {
    const values = Object.values(drafts);
    const present = values.filter((d) => d.status === 'present').length;
    const late = values.filter((d) => d.status === 'late').length;
    return { total: values.length, present, late, absent: values.length - present - late, rate: values.length ? ((present + late) / values.length) * 100 : 0 };
  }, [drafts]);
  const dirty = useMemo(() => {
    if (!session) return false;
    const saved = Object.fromEntries(session.records.map((r) => [r.studentId, `${r.status}|${r.note ?? ''}`]));
    const keys = Object.keys(drafts);
    return keys.length !== session.records.length || keys.some((key) => saved[key] !== `${drafts[key].status}|${drafts[key].note.trim()}`);
  }, [session, drafts]);

  const save = useApiMutation({
    mutationFn: (records: RecordInput[]) => api.put(`/attendance/sessions/${id}/records`, { records }),
    invalidate: [['attendance'], ['dashboard']],
    successMessage: 'Attendance saved',
  });
  const removeRecord = useApiMutation({
    mutationFn: (studentId: string) => api.delete(`/attendance/sessions/${id}/records/${studentId}`),
    invalidate: [['attendance'], ['dashboard']],
    successMessage: 'Student removed from session',
  });

  if (isLoading) return <PageSkeleton stats={0} />;
  if (error || !session) return <ErrorState error={error} onRetry={refetch} />;

  const savedIds = new Set(session.records.map((r) => r.studentId));
  const setStatus = (studentId: string, status: AttendanceStatus) => setDrafts((d) => ({ ...d, [studentId]: { ...d[studentId], status } }));
  const setNote = (studentId: string, note: string) => setDrafts((d) => ({ ...d, [studentId]: { ...d[studentId], note } }));
  const markAll = (status: AttendanceStatus) =>
    setDrafts((d) => Object.fromEntries(Object.entries(d).map(([key, value]) => [key, { ...value, status }])));
  const addStudents = (ids: Array<{ id: string; fullName: string }>) =>
    setDrafts((d) => ({ ...d, ...Object.fromEntries(ids.map((s) => [s.id, { fullName: s.fullName, status: 'present' as const, note: '' }])) }));
  const discardUnsaved = (studentId: string) =>
    setDrafts((d) => {
      const next = { ...d };
      delete next[studentId];
      return next;
    });

  const submit = () =>
    save.mutate(Object.entries(drafts).map(([studentId, draft]) => ({ studentId, status: draft.status, note: draft.note.trim() || undefined })));

  const rows = Object.entries(drafts).sort(([, a], [, b]) => a.fullName.localeCompare(b.fullName));

  return (
    <>
      <PageHeader
        eyebrow={
          <Link to="/teacher/attendance" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Attendance
          </Link>
        }
        title={session.title}
        description={`${formatDate(session.date)}${session.notes ? ` · ${session.notes}` : ''}`}
        actions={
          <>
            <EditSessionDialog session={session} />
            <Button onClick={submit} disabled={!dirty || rows.length === 0 || save.isPending}>
              <Save /> {save.isPending ? 'Saving…' : 'Save attendance'}
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Present', value: counts.present, className: 'text-success' },
          { label: 'Late', value: counts.late, className: 'text-warning' },
          { label: 'Absent', value: counts.absent, className: 'text-destructive' },
          { label: 'Attendance', value: formatPercent(counts.rate, 0), className: 'text-primary' },
        ].map((item) => (
          <Card key={item.label} className="p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.label}</p>
            <p className={cn('mt-1 text-2xl font-semibold', item.className)}>{item.value}</p>
          </Card>
        ))}
      </div>

      <Card className="mt-6">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <div className="space-y-1">
            <CardTitle>Students ({counts.total})</CardTitle>
            <CardDescription>{dirty ? 'You have unsaved changes.' : 'All changes saved.'}</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => markAll('present')} disabled={rows.length === 0}>
              <CheckCheck /> Mark all present
            </Button>
            {missing.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => addStudents(missing)}>
                <UserPlus /> Add {missing.length} missing
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {rows.length === 0 && <EmptyState icon={UserPlus} title="No students in this session" description="Add active students to start marking." />}
          {rows.map(([studentId, draft]) => (
            <div key={studentId} className="flex flex-col gap-3 rounded-lg border p-3 md:flex-row md:items-center">
              <div className="min-w-0 md:w-56">
                <p className="truncate font-medium">{draft.fullName}</p>
                {!savedIds.has(studentId) && <p className="text-xs text-primary">Not saved yet</p>}
              </div>
              <div className="inline-flex w-fit rounded-lg border bg-muted/50 p-0.5" role="radiogroup" aria-label={`Status for ${draft.fullName}`}>
                {STATUSES.map((status) => (
                  <button
                    key={status}
                    type="button"
                    role="radio"
                    aria-checked={draft.status === status}
                    onClick={() => setStatus(studentId, status)}
                    className={cn(
                      'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                      draft.status === status ? STATUS_STYLES[status].active : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {STATUS_STYLES[status].label}
                  </button>
                ))}
              </div>
              <Input value={draft.note} onChange={(e) => setNote(studentId, e.target.value)} placeholder="Note (optional)" maxLength={200} className="h-9 md:flex-1" />
              {savedIds.has(studentId) ? (
                <ConfirmDialog
                  title="Remove from session?"
                  description={`${draft.fullName}'s record for this session will be deleted.`}
                  confirmLabel="Remove"
                  destructive
                  onConfirm={() => removeRecord.mutateAsync(studentId)}
                  trigger={
                    <Button variant="ghost" size="icon" aria-label={`Remove ${draft.fullName}`} className="self-end md:self-auto">
                      <X />
                    </Button>
                  }
                />
              ) : (
                <Button variant="ghost" size="icon" aria-label={`Discard ${draft.fullName}`} onClick={() => discardUnsaved(studentId)} className="self-end md:self-auto">
                  <X />
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </>
  );
}

function EditSessionDialog({ session }: { session: AttendanceSessionDetail }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: session.title, date: session.date, notes: session.notes ?? '' });
  useEffect(() => {
    if (open) setForm({ title: session.title, date: session.date, notes: session.notes ?? '' });
  }, [open, session]);

  const update = useApiMutation({
    mutationFn: () => api.patch(`/attendance/sessions/${session.id}`, { title: form.title.trim(), date: form.date, notes: form.notes.trim() || undefined }),
    invalidate: [['attendance']],
    successMessage: 'Session updated',
    onSuccess: () => setOpen(false),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    update.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Pencil /> Edit
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit session</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <FormField label="Title" htmlFor="edit-title" required>
            <Input id="edit-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength={150} />
          </FormField>
          <FormField label="Date" htmlFor="edit-date" required>
            <Input id="edit-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
          </FormField>
          <FormField label="Notes" htmlFor="edit-notes">
            <Textarea id="edit-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} maxLength={500} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
