import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Bell, CheckCheck, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/page-header';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { AppNotification } from '@/types/api';
import { cn } from '@/utils/cn';
import { formatDateTime, timeAgo } from '@/utils/format';
import { NotificationIcon } from './notification-icon';

const PAGE_SIZE = 20;

/** Full notification history with unread filter (shared by teacher and student). */
export default function NotificationsPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [page, setPage] = useState(1);
  const params = { unreadOnly: filter === 'unread', page, pageSize: PAGE_SIZE };
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.notifications(params),
    queryFn: () => api.getPage<AppNotification[]>('/notifications', params),
    placeholderData: keepPreviousData,
  });

  const markAll = useApiMutation({ mutationFn: () => api.post<{ updated: number }>('/notifications/read-all'), invalidate: [['notifications']], successMessage: 'All caught up' });
  const markRead = useApiMutation({ mutationFn: (id: string) => api.post(`/notifications/${id}/read`), invalidate: [['notifications']] });
  const remove = useApiMutation({ mutationFn: (id: string) => api.delete(`/notifications/${id}`), invalidate: [['notifications']] });

  const open = (notification: AppNotification) => {
    if (!notification.readAt) markRead.mutate(notification.id);
    if (notification.link) navigate(notification.link);
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Updates about assignments, classes, results, messages and payments."
        actions={
          <Button variant="outline" onClick={() => markAll.mutate()} disabled={markAll.isPending}>
            <CheckCheck /> Mark all as read
          </Button>
        }
      />
      <Tabs
        value={filter}
        onValueChange={(value) => {
          setFilter(value as typeof filter);
          setPage(1);
        }}
        className="mb-4"
      >
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="unread">Unread</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <TableSkeleton rows={6} />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data!.data.length === 0 ? (
        <EmptyState icon={Bell} title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'} />
      ) : (
        <Card className="divide-y">
          {data!.data.map((notification) => (
            <div key={notification.id} className={cn('group flex items-start gap-3 p-4 transition-colors hover:bg-muted/40', !notification.readAt && 'bg-primary/5')}>
              <NotificationIcon type={notification.type} className="mt-0.5" />
              <button type="button" onClick={() => open(notification)} className="min-w-0 flex-1 text-left">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium">{notification.title}</p>
                  {!notification.readAt && <span className="h-2 w-2 rounded-full bg-primary" aria-label="Unread" />}
                </div>
                <p className="text-sm text-muted-foreground">{notification.body}</p>
                <p className="mt-1 text-xs text-muted-foreground" title={formatDateTime(notification.createdAt)}>
                  {timeAgo(notification.createdAt)}
                </p>
              </button>
              <Button variant="ghost" size="icon" className="opacity-60 group-hover:opacity-100" onClick={() => remove.mutate(notification.id)} aria-label="Delete notification">
                <Trash2 />
              </Button>
            </div>
          ))}
          {data!.meta.totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 text-sm">
              <span className="text-muted-foreground">
                Page {data!.meta.page} of {data!.meta.totalPages}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft /> Previous
                </Button>
                <Button variant="outline" size="sm" disabled={page >= data!.meta.totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next <ChevronRight />
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
