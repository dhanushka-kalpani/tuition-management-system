import { CalendarClock, MapPin, Pencil, RotateCcw, Trash2, Video, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api } from '@/services/api-client';
import type { ClassSession } from '@/types/api';
import { formatDate, formatTime } from '@/utils/format';

interface ClassDetailsDialogProps {
  session: ClassSession | null;
  canManage: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (session: ClassSession) => void;
}

/** Class details for everyone, plus edit/cancel/restore/delete actions for the teacher. */
export function ClassDetailsDialog({ session, canManage, onOpenChange, onEdit }: ClassDetailsDialogProps) {
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');

  useEffect(() => {
    setCancelling(false);
    setReason('');
  }, [session]);

  const invalidate = [['scheduling'], ['dashboard']];
  const close = () => onOpenChange(false);
  const cancel = useApiMutation({
    mutationFn: () => api.post(`/scheduling/classes/${session!.id}/cancel`, { reason: reason.trim() || undefined }),
    invalidate,
    successMessage: 'Class cancelled – students have been notified',
    onSuccess: close,
  });
  const restore = useApiMutation({
    mutationFn: () => api.post(`/scheduling/classes/${session!.id}/restore`),
    invalidate,
    successMessage: 'Class restored',
    onSuccess: close,
  });
  const remove = useApiMutation({
    mutationFn: () => api.delete(`/scheduling/classes/${session!.id}`),
    invalidate,
    successMessage: 'Class deleted',
    onSuccess: close,
  });

  return (
    <Dialog open={Boolean(session)} onOpenChange={onOpenChange}>
      <DialogContent>
        {session && (
          <>
            <DialogHeader>
              <div className="flex items-center gap-2">
                <StatusBadge status={session.displayStatus} />
              </div>
              <DialogTitle className={session.displayStatus === 'cancelled' ? 'line-through decoration-destructive/60' : undefined}>{session.title}</DialogTitle>
              {session.topic && <DialogDescription>{session.topic}</DialogDescription>}
            </DialogHeader>

            <div className="space-y-3 text-sm">
              <p className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-muted-foreground" />
                {formatDate(session.startsAt)} · {formatTime(session.startsAt)} – {formatTime(session.endsAt)}
              </p>
              {session.location && (
                <p className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-muted-foreground" /> {session.location}
                </p>
              )}
              {session.description && <p className="whitespace-pre-wrap text-muted-foreground">{session.description}</p>}
              {session.displayStatus === 'cancelled' && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                  <p className="font-medium text-destructive">This class has been cancelled.</p>
                  {session.cancellationReason && <p className="text-muted-foreground">Reason: {session.cancellationReason}</p>}
                </div>
              )}
              {session.meetingUrl && session.displayStatus === 'scheduled' && (
                <Button asChild className="w-full">
                  <a href={session.meetingUrl} target="_blank" rel="noopener noreferrer">
                    <Video /> Join online class
                  </a>
                </Button>
              )}
            </div>

            {canManage && cancelling && (
              <div className="space-y-2">
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional, shared with students)" rows={2} maxLength={300} autoFocus />
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setCancelling(false)}>
                    Keep class
                  </Button>
                  <Button variant="destructive" size="sm" onClick={() => cancel.mutate()} disabled={cancel.isPending}>
                    {cancel.isPending ? 'Cancelling…' : 'Confirm cancellation'}
                  </Button>
                </div>
              </div>
            )}

            {canManage && !cancelling && (
              <DialogFooter className="gap-2 sm:justify-between">
                <ConfirmDialog
                  trigger={
                    <Button variant="ghost" className="text-destructive hover:text-destructive">
                      <Trash2 /> Delete
                    </Button>
                  }
                  title="Delete this class?"
                  description="The class is removed from the timetable. Students are not notified – cancel it instead if they need to know."
                  confirmLabel="Delete"
                  destructive
                  onConfirm={() => remove.mutateAsync()}
                />
                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                  {session.displayStatus === 'cancelled' ? (
                    <Button variant="outline" onClick={() => restore.mutate()} disabled={restore.isPending}>
                      <RotateCcw /> Restore
                    </Button>
                  ) : (
                    session.displayStatus === 'scheduled' && (
                      <Button variant="outline" onClick={() => setCancelling(true)}>
                        <XCircle /> Cancel class
                      </Button>
                    )
                  )}
                  <Button onClick={() => onEdit(session)}>
                    <Pencil /> Edit
                  </Button>
                </div>
              </DialogFooter>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
