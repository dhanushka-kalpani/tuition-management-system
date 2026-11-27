import { eachDayOfInterval, format, isToday } from 'date-fns';
import type { ClassSession } from '@/types/api';
import { cn } from '@/utils/cn';
import { formatTime } from '@/utils/format';
import { classesOnDay, classTone } from './schedule-utils';

interface WeekViewProps {
  start: Date;
  end: Date;
  classes: ClassSession[];
  onSelect: (session: ClassSession) => void;
}

/**
 * Seven day columns on desktop; a stacked list of days on small screens
 * (days without classes are hidden on mobile to keep the list short).
 */
export function WeekView({ start, end, classes, onSelect }: WeekViewProps) {
  const days = eachDayOfInterval({ start, end });

  return (
    <div className="grid gap-2 md:grid-cols-7">
      {days.map((day) => {
        const items = classesOnDay(classes, day);
        const today = isToday(day);
        return (
          <div
            key={day.toISOString()}
            className={cn('rounded-lg border bg-card p-2 md:min-h-[220px]', items.length === 0 && 'hidden md:block', today && 'border-primary/50 ring-1 ring-primary/30')}
          >
            <div className="mb-2 flex items-baseline gap-2 md:flex-col md:items-start md:gap-0">
              <span className={cn('text-xs font-medium uppercase text-muted-foreground', today && 'text-primary')}>{format(day, 'EEE')}</span>
              <span className={cn('text-lg font-semibold', today && 'text-primary')}>{format(day, 'd')}</span>
              <span className="text-xs text-muted-foreground md:hidden">{format(day, 'MMMM')}</span>
            </div>
            <div className="space-y-1.5">
              {items.map((session) => (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => onSelect(session)}
                  className={cn('w-full rounded-md border px-2 py-1.5 text-left text-xs transition-opacity hover:opacity-80', classTone(session))}
                >
                  <p className="font-semibold">{formatTime(session.startsAt)}</p>
                  <p className="line-clamp-2">{session.title}</p>
                  {session.topic && <p className="line-clamp-1 opacity-80">{session.topic}</p>}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      {classes.length === 0 && <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground md:hidden">No classes this week</p>}
    </div>
  );
}
