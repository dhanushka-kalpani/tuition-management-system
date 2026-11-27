import { eachDayOfInterval, format, isSameMonth, isToday } from 'date-fns';
import type { ClassSession } from '@/types/api';
import { cn } from '@/utils/cn';
import { formatTime } from '@/utils/format';
import { classesOnDay, classTone } from './schedule-utils';

interface MonthViewProps {
  month: Date;
  start: Date;
  end: Date;
  classes: ClassSession[];
  onSelect: (session: ClassSession) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MAX_CHIPS = 3;

/** Month grid. On small screens chips collapse to coloured dots to fit the narrow cells. */
export function MonthView({ month, start, end, classes, onSelect }: MonthViewProps) {
  const days = eachDayOfInterval({ start, end });

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <div className="grid grid-cols-7 border-b bg-muted/40">
        {WEEKDAYS.map((day) => (
          <div key={day} className="py-2 text-center text-xs font-medium uppercase text-muted-foreground">
            <span className="sm:hidden">{day.charAt(0)}</span>
            <span className="hidden sm:inline">{day}</span>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day) => {
          const items = classesOnDay(classes, day);
          const inMonth = isSameMonth(day, month);
          return (
            <div key={day.toISOString()} className={cn('min-h-[64px] border-b border-r p-1 sm:min-h-[110px] sm:p-1.5', !inMonth && 'bg-muted/30 text-muted-foreground/60')}>
              <span
                className={cn(
                  'mb-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium',
                  isToday(day) && 'bg-primary text-primary-foreground',
                )}
              >
                {format(day, 'd')}
              </span>
              <div className="hidden space-y-1 sm:block">
                {items.slice(0, MAX_CHIPS).map((session) => (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => onSelect(session)}
                    className={cn('block w-full truncate rounded border px-1.5 py-0.5 text-left text-[11px] hover:opacity-80', classTone(session))}
                  >
                    {formatTime(session.startsAt)} {session.title}
                  </button>
                ))}
                {items.length > MAX_CHIPS && (
                  <button type="button" onClick={() => onSelect(items[MAX_CHIPS]!)} className="px-1 text-[11px] text-muted-foreground hover:underline">
                    +{items.length - MAX_CHIPS} more
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1 sm:hidden">
                {items.map((session) => (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => onSelect(session)}
                    aria-label={session.title}
                    className={cn(
                      'h-2.5 w-2.5 rounded-full',
                      session.displayStatus === 'cancelled' ? 'bg-destructive' : session.displayStatus === 'completed' ? 'bg-muted-foreground' : 'bg-primary',
                    )}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
