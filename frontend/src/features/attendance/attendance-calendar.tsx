import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, isToday, startOfMonth, startOfWeek, subMonths } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { AttendanceStatus } from '@/types/api';
import { cn } from '@/utils/cn';
import { STATUS_STYLES } from './api';

interface CalendarRecord {
  date: string;
  title: string;
  status: AttendanceStatus;
}

/**
 * Month grid showing each class day coloured by attendance status.
 * Starts on the month of the most recent record (or the current month).
 */
export function AttendanceCalendar({ records }: { records: CalendarRecord[] }) {
  const latest = records[0]?.date;
  const [month, setMonth] = useState(() => startOfMonth(latest ? new Date(`${latest}T00:00:00`) : new Date()));

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarRecord[]>();
    for (const record of records) map.set(record.date, [...(map.get(record.date) ?? []), record]);
    return map;
  }, [records]);

  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(month)), end: endOfWeek(endOfMonth(month)) });
  const monthKey = format(month, 'yyyy-MM');
  const monthRecords = records.filter((r) => r.date.startsWith(monthKey));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Button variant="outline" size="icon" onClick={() => setMonth((m) => subMonths(m, 1))} aria-label="Previous month">
          <ChevronLeft />
        </Button>
        <div className="text-center">
          <p className="font-semibold">{format(month, 'MMMM yyyy')}</p>
          <p className="text-xs text-muted-foreground">
            {monthRecords.length} class{monthRecords.length === 1 ? '' : 'es'} this month
          </p>
        </div>
        <Button variant="outline" size="icon" onClick={() => setMonth((m) => addMonths(m, 1))} aria-label="Next month">
          <ChevronRight />
        </Button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <div key={day} className="py-1">
            {day}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const key = format(day, 'yyyy-MM-dd');
          const entries = byDate.get(key) ?? [];
          // When several sessions share a day, show the "worst" status.
          const status = entries.find((e) => e.status === 'absent')?.status ?? entries.find((e) => e.status === 'late')?.status ?? entries[0]?.status;
          const cell = (
            <div
              className={cn(
                'flex aspect-square flex-col items-center justify-center rounded-lg text-sm transition-colors',
                !isSameMonth(day, month) && 'opacity-35',
                status ? STATUS_STYLES[status].soft : 'text-muted-foreground',
                status && 'font-semibold',
                isToday(day) && 'ring-2 ring-primary ring-offset-1 ring-offset-background',
              )}
            >
              {format(day, 'd')}
              {status && <span className={cn('mt-0.5 h-1.5 w-1.5 rounded-full', STATUS_STYLES[status].dot)} />}
            </div>
          );
          return entries.length ? (
            <Tooltip key={key}>
              <TooltipTrigger asChild>{cell}</TooltipTrigger>
              <TooltipContent>
                {entries.map((entry) => (
                  <p key={entry.title}>
                    {entry.title}: {STATUS_STYLES[entry.status].label}
                  </p>
                ))}
              </TooltipContent>
            </Tooltip>
          ) : (
            <div key={key}>{cell}</div>
          );
        })}
      </div>

      <div className="flex flex-wrap justify-center gap-4 text-xs">
        {(Object.keys(STATUS_STYLES) as AttendanceStatus[]).map((status) => (
          <span key={status} className="flex items-center gap-1.5">
            <span className={cn('h-2.5 w-2.5 rounded-full', STATUS_STYLES[status].dot)} />
            {STATUS_STYLES[status].label}
          </span>
        ))}
      </div>
    </div>
  );
}
