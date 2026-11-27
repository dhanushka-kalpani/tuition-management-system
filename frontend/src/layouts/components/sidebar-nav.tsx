import { useQuery } from '@tanstack/react-query';
import { GraduationCap } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '@/contexts/auth-context';
import { useSettings } from '@/hooks/use-settings';
import { NAVIGATION } from '@/routes/navigation';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import { cn } from '@/utils/cn';

/** Sidebar contents (shared by the desktop sidebar and the mobile drawer). */
export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  const { data: settings } = useSettings();
  const { data: unread } = useQuery({
    queryKey: queryKeys.unreadMessages,
    queryFn: () => api.get<{ count: number }>('/messages/unread-count'),
    enabled: Boolean(user),
    refetchInterval: 60_000,
  });
  if (!user) return null;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-3 px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-accent text-white shadow-sm">
          <GraduationCap className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-tight">Smart Tuition</p>
          <p className="truncate text-xs text-muted-foreground">{settings?.className ?? 'Class management'}</p>
        </div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4 scrollbar-thin">
        {NAVIGATION[user.role].map((section, index) => (
          <div key={section.title ?? index} className="space-y-1">
            {section.title && <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">{section.title}</p>}
            {section.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === `/${user.role}`}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-sidebar-muted hover:text-foreground',
                  )
                }
              >
                <item.icon className="h-[18px] w-[18px] shrink-0" />
                <span className="flex-1">{item.label}</span>
                {item.badge === 'messages' && (unread?.count ?? 0) > 0 && (
                  <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">{unread!.count}</span>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="m-3 rounded-lg bg-sidebar-muted p-3 text-xs text-muted-foreground">
        Signed in as <span className="font-medium capitalize text-foreground">{user.role}</span>
      </div>
    </div>
  );
}
