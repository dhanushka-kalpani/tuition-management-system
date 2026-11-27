import { Bell, BookOpen, CalendarDays, ClipboardList, CreditCard, GraduationCap, Megaphone, MessageSquare, UserPlus } from 'lucide-react';
import type { NotificationType } from '@/types/api';
import { cn } from '@/utils/cn';

const ICONS: Record<NotificationType, { icon: typeof Bell; className: string }> = {
  assignment: { icon: ClipboardList, className: 'bg-primary/10 text-primary' },
  resource: { icon: BookOpen, className: 'bg-accent/10 text-accent' },
  schedule: { icon: CalendarDays, className: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' },
  announcement: { icon: Megaphone, className: 'bg-warning/15 text-warning' },
  message: { icon: MessageSquare, className: 'bg-primary/10 text-primary' },
  exam: { icon: GraduationCap, className: 'bg-success/10 text-success' },
  payment: { icon: CreditCard, className: 'bg-destructive/10 text-destructive' },
  student: { icon: UserPlus, className: 'bg-accent/10 text-accent' },
  system: { icon: Bell, className: 'bg-muted text-muted-foreground' },
};

export function NotificationIcon({ type, className }: { type: NotificationType; className?: string }) {
  const { icon: Icon, className: tone } = ICONS[type] ?? ICONS.system;
  return (
    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', tone, className)}>
      <Icon className="h-4 w-4" />
    </span>
  );
}
