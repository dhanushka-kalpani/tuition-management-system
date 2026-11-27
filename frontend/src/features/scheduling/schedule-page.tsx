import { useQuery } from '@tanstack/react-query';
import { addMonths, addWeeks, format, isSameMonth } from 'date-fns';
import { CalendarDays, ChevronLeft, ChevronRight, MapPin, Plus, Video } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/auth-context';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { ClassSession } from '@/types/api';
import { formatRelativeDay, formatTime } from '@/utils/format';
import { AnnouncementsPanel } from './announcements-panel';
import { ClassDetailsDialog } from './class-details-dialog';
import { ClassFormDialog } from './class-form-dialog';
import { MonthView } from './month-view';
import { visibleRange, type CalendarView } from './schedule-utils';
import { WeekView } from './week-view';

/** Class timetable (week/month calendar), upcoming classes and announcements. */
export default function SchedulePage() {
  const { user } = useAuth();
  const isTeacher = user?.role === 'teacher';
  const [view, setView] = useState<CalendarView>('week');
  const [cursor, setCursor] = useState(() => new Date());
  const [selected, setSelected] = useState<ClassSession | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ClassSession | null>(null);

  const { start, end } = visibleRange(view, cursor);
  const range = { from: start.toISOString(), to: end.toISOString() };
  const { data: classes = [], isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.classes(range),
    queryFn: () => api.get<ClassSession[]>('/scheduling/classes', range),
  });
  const { data: upcoming = [], isLoading: upcomingLoading } = useQuery({
    queryKey: queryKeys.upcomingClasses,
    queryFn: () => api.get<ClassSession[]>('/scheduling/classes/upcoming'),
  });

  const step = (direction: 1 | -1) => setCursor((current) => (view === 'week' ? addWeeks(current, direction) : addMonths(current, direction)));
  const title =
    view === 'week'
      ? isSameMonth(start, end)
        ? `${format(start, 'd')} – ${format(end, 'd MMMM yyyy')}`
        : `${format(start, 'd MMM')} – ${format(end, 'd MMM yyyy')}`
      : format(cursor, 'MMMM yyyy');

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  return (
    <div>
      <PageHeader
        title="Class schedule"
        description={isTeacher ? 'Plan classes, notify students about changes and publish announcements.' : 'Your upcoming and past classes.'}
        actions={
          isTeacher && (
            <Button onClick={openCreate}>
              <Plus /> Schedule class
            </Button>
          )
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" onClick={() => step(-1)} aria-label="Previous">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={() => setCursor(new Date())}>
                Today
              </Button>
              <Button variant="outline" size="icon" onClick={() => step(1)} aria-label="Next">
                <ChevronRight className="h-4 w-4" />
              </Button>
              <h2 className="ml-1 text-base font-semibold">{title}</h2>
            </div>
            <Tabs value={view} onValueChange={(value) => setView(value as CalendarView)}>
              <TabsList>
                <TabsTrigger value="week">Week</TabsTrigger>
                <TabsTrigger value="month">Month</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {isLoading ? (
            <Skeleton className="h-80 rounded-xl" />
          ) : error ? (
            <ErrorState error={error} onRetry={() => refetch()} />
          ) : view === 'week' ? (
            <WeekView start={start} end={end} classes={classes} onSelect={setSelected} />
          ) : (
            <MonthView month={cursor} start={start} end={end} classes={classes} onSelect={setSelected} />
          )}

          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-primary" /> Scheduled
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground" /> Completed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-destructive" /> Cancelled
            </span>
          </div>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-primary" /> Upcoming classes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {upcomingLoading ? (
                <>
                  <Skeleton className="h-14" />
                  <Skeleton className="h-14" />
                </>
              ) : upcoming.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No upcoming classes.</p>
              ) : (
                upcoming.slice(0, 6).map((session) => (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => setSelected(session)}
                    className="flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted/50"
                  >
                    <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <span className="text-[10px] font-medium uppercase leading-none">{format(new Date(session.startsAt), 'MMM')}</span>
                      <span className="text-sm font-semibold leading-tight">{format(new Date(session.startsAt), 'd')}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{session.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatRelativeDay(session.startsAt)} – {formatTime(session.endsAt)}
                      </p>
                      {(session.location || session.meetingUrl) && (
                        <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                          {session.meetingUrl ? <Video className="h-3 w-3" /> : <MapPin className="h-3 w-3" />}
                          {session.location ?? 'Online'}
                        </p>
                      )}
                    </div>
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          <AnnouncementsPanel canManage={isTeacher} />
        </div>
      </div>

      <ClassDetailsDialog
        session={selected}
        canManage={isTeacher}
        onOpenChange={(open) => !open && setSelected(null)}
        onEdit={(session) => {
          setSelected(null);
          setEditing(session);
          setFormOpen(true);
        }}
      />
      {isTeacher && <ClassFormDialog open={formOpen} onOpenChange={setFormOpen} session={editing} />}
    </div>
  );
}
