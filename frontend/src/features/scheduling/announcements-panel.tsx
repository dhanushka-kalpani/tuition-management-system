import { useQuery } from '@tanstack/react-query';
import { Megaphone, Pin, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormField } from '@/components/form-field';
import { ErrorState } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { Announcement } from '@/types/api';
import { timeAgo } from '@/utils/format';

/** Class announcements (pinned first). The teacher can publish and delete them. */
export function AnnouncementsPanel({ canManage }: { canManage: boolean }) {
  const [formOpen, setFormOpen] = useState(false);
  const { data: announcements, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.announcements,
    queryFn: () => api.get<Announcement[]>('/scheduling/announcements'),
  });
  const remove = useApiMutation({
    mutationFn: (id: string) => api.delete(`/scheduling/announcements/${id}`),
    invalidate: [['scheduling'], ['dashboard']],
    successMessage: 'Announcement deleted',
  });

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-primary" /> Announcements
        </CardTitle>
        {canManage && (
          <Button size="sm" variant="outline" onClick={() => setFormOpen(true)}>
            <Plus /> New
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <>
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </>
        ) : error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : !announcements?.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No announcements yet.</p>
        ) : (
          announcements.map((announcement) => (
            <div key={announcement.id} className={announcement.pinned ? 'rounded-lg border border-primary/30 bg-primary/5 p-3' : 'rounded-lg border p-3'}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-sm font-medium">
                    {announcement.pinned && <Pin className="h-3.5 w-3.5 shrink-0 text-primary" />}
                    {announcement.title}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{announcement.body}</p>
                  <p className="mt-1.5 text-xs text-muted-foreground">{timeAgo(announcement.createdAt)}</p>
                </div>
                {canManage && (
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive" aria-label="Delete announcement">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    }
                    title="Delete announcement?"
                    description={`"${announcement.title}" will be removed.`}
                    confirmLabel="Delete"
                    destructive
                    onConfirm={() => remove.mutateAsync(announcement.id)}
                  />
                )}
              </div>
            </div>
          ))
        )}
      </CardContent>
      {canManage && <AnnouncementFormDialog open={formOpen} onOpenChange={setFormOpen} />}
    </Card>
  );
}

function AnnouncementFormDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pinned, setPinned] = useState(false);

  const create = useApiMutation({
    mutationFn: () => api.post('/scheduling/announcements', { title, body, pinned }),
    invalidate: [['scheduling'], ['dashboard']],
    successMessage: 'Announcement published',
    onSuccess: () => {
      setTitle('');
      setBody('');
      setPinned(false);
      onOpenChange(false);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New announcement</DialogTitle>
          <DialogDescription>All students are notified.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <FormField label="Title" htmlFor="announcement-title" required>
            <Input id="announcement-title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={150} />
          </FormField>
          <FormField label="Message" htmlFor="announcement-body" required>
            <Textarea id="announcement-body" rows={5} value={body} onChange={(e) => setBody(e.target.value)} required maxLength={5000} />
          </FormField>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <Label htmlFor="announcement-pinned">Pin to top</Label>
            <Switch id="announcement-pinned" checked={pinned} onCheckedChange={setPinned} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending || title.trim().length < 2 || !body.trim()}>
              {create.isPending ? 'Publishing…' : 'Publish'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
