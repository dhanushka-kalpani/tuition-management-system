import { useQuery } from '@tanstack/react-query';
import { CalendarClock, ClipboardList, Paperclip, Plus, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/page-header';
import { SearchInput } from '@/components/search-input';
import { StatCard } from '@/components/stat-card';
import { EmptyState, ErrorState } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { TeacherAssignment } from '@/types/api';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/format';
import { AssignmentFormDialog } from './assignment-form-dialog';
import { dueInfo, percentage } from './assignment-utils';

/** Teacher view of all assignments with submission progress. */
export default function TeacherAssignmentsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.assignments,
    queryFn: () => api.get<TeacherAssignment[]>('/assignments'),
  });

  const assignments = useMemo(
    () => (data ?? []).filter((a) => a.title.toLowerCase().includes(search.trim().toLowerCase())),
    [data, search],
  );
  const totals = useMemo(() => {
    const list = data ?? [];
    return {
      open: list.filter((a) => !dueInfo(a.dueDate).overdue).length,
      awaiting: list.reduce((sum, a) => sum + a.stats.awaitingEvaluation, 0),
      evaluated: list.reduce((sum, a) => sum + a.stats.evaluated, 0),
    };
  }, [data]);

  return (
    <div>
      <PageHeader
        title="Assignments"
        description="Create assignments, track submissions and evaluate student work."
        actions={
          <Button onClick={() => setFormOpen(true)}>
            <Plus /> New assignment
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Open assignments" value={isLoading ? '—' : totals.open} icon={ClipboardList} />
        <StatCard label="Awaiting evaluation" value={isLoading ? '—' : totals.awaiting} icon={CalendarClock} tone="warning" />
        <StatCard label="Evaluated submissions" value={isLoading ? '—' : totals.evaluated} icon={Users} tone="success" />
      </div>

      <SearchInput value={search} onChange={setSearch} placeholder="Search assignments…" className="mb-4 sm:max-w-sm" />

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : assignments.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={search ? 'No matching assignments' : 'No assignments yet'}
          description={search ? 'Try a different search.' : 'Create an assignment and your students will be notified.'}
          action={
            !search && (
              <Button onClick={() => setFormOpen(true)}>
                <Plus /> New assignment
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-3">
          {assignments.map((assignment) => {
            const due = dueInfo(assignment.dueDate);
            const { assigned, submitted, awaitingEvaluation } = assignment.stats;
            return (
              <Link key={assignment.id} to={`/teacher/assignments/${assignment.id}`} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Card className="p-4 transition-shadow hover:shadow-md sm:p-5">
                  <div className="flex flex-col gap-4 md:flex-row md:items-center">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-medium">{assignment.title}</p>
                        {awaitingEvaluation > 0 && <Badge variant="warning">{awaitingEvaluation} to evaluate</Badge>}
                        {assignment.audience === 'selected' && <Badge variant="outline">Selected students</Badge>}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className={cn('flex items-center gap-1', due.overdue ? 'text-muted-foreground' : due.soon && 'font-medium text-warning')}>
                          <CalendarClock className="h-3.5 w-3.5" />
                          {formatDateTime(assignment.dueDate)} · {due.overdue ? 'Closed' : due.label}
                        </span>
                        <span>{assignment.maxMarks} marks</span>
                        {assignment.attachments.length > 0 && (
                          <span className="flex items-center gap-1">
                            <Paperclip className="h-3.5 w-3.5" /> {assignment.attachments.length}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="w-full space-y-1.5 md:w-56">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Submitted</span>
                        <span className="font-medium">
                          {submitted}/{assigned}
                        </span>
                      </div>
                      <Progress value={percentage(submitted, assigned)} />
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      <AssignmentFormDialog open={formOpen} onOpenChange={setFormOpen} onSaved={(saved) => navigate(`/teacher/assignments/${saved.id}`)} />
    </div>
  );
}
