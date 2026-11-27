import { useQuery } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAuth } from '@/contexts/auth-context';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { AppNotification } from '@/types/api';
import { cn } from '@/utils/cn';
import { timeAgo } from '@/utils/format';
import { NotificationIcon } from '@/features/notifications/notification-icon';

/** Top-bar bell with unread badge and the latest notifications. */
export function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { data: unread } = useQuery({
    queryKey: queryKeys.unreadNotifications,
    queryFn: () => api.get<{ count: number }>('/notifications/unread-count'),
    refetchInterval: 60_000,
  });
  const { data: recent = [] } = useQuery({
    queryKey: queryKeys.notifications({ pageSize: 8 }),
    queryFn: () => api.get<AppNotification[]>('/notifications', { pageSize: 8 }),
    enabled: open,
  });
  const markAll = useApiMutation({ mutationFn: () => api.post('/notifications/read-all'), invalidate: [['notifications']] });
  const markOne = useApiMutation({ mutationFn: (id: string) => api.post(`/notifications/${id}/read`), invalidate: [['notifications']] });

  const openNotification = (notification: AppNotification) => {
    if (!notification.readAt) markOne.mutate(notification.id);
    setOpen(false);
    if (notification.link) navigate(notification.link);
  };
  const count = unread?.count ?? 0;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications (${count} unread)`}>
          <Bell className="h-5 w-5" />
          {count > 0 && (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
              {count > 9 ? '9+' : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[calc(100vw-2rem)] max-w-sm p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold">Notifications</p>
          <Button variant="ghost" size="sm" disabled={count === 0} onClick={() => markAll.mutate()}>
            <CheckCheck /> Mark all read
          </Button>
        </div>
        <div className="max-h-96 overflow-y-auto scrollbar-thin">
          {recent.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">You&apos;re all caught up</p>}
          {recent.map((notification) => (
            <button
              key={notification.id}
              onClick={() => openNotification(notification)}
              className={cn('flex w-full gap-3 border-b px-4 py-3 text-left transition-colors last:border-0 hover:bg-muted/60', !notification.readAt && 'bg-primary/5')}
            >
              <NotificationIcon type={notification.type} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{notification.title}</p>
                <p className="line-clamp-2 text-xs text-muted-foreground">{notification.body}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">{timeAgo(notification.createdAt)}</p>
              </div>
              {!notification.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />}
            </button>
          ))}
        </div>
        <Link to={`/${user?.role}/notifications`} onClick={() => setOpen(false)} className="block border-t px-4 py-2.5 text-center text-sm font-medium text-primary hover:bg-muted/50">
          View all notifications
        </Link>
      </PopoverContent>
    </Popover>
  );
}
