import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock, ClipboardList, Paperclip } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/page-header';
import { EmptyState, ErrorState } from '@/components/states';
import { StatusBadge } from '@/components/status-badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { StudentAssignment } from '@/types/api';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/format';
import { dueInfo } from './assignment-utils';

/** Student's assignments split into To do / Submitted / Evaluated. */
export default function StudentAssignmentsPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.assignments,
    queryFn: () => api.get<StudentAssignment[]>('/assignments'),
  });

  const all = data ?? [];
  // To-do items are most useful soonest-deadline first.
  const todo = all.filter((a) => a.status === 'pending').sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const submitted = all.filter((a) => a.status === 'submitted' || a.status === 'late');
  const evaluated = all.filter((a) => a.status === 'evaluated');

  return (
    <div>
      <PageHeader title="Assignments" description="View your assignments, submit work and see your marks and feedback." />
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : (
        <Tabs defaultValue="todo">
          <TabsList>
            <TabsTrigger value="todo">To do ({todo.length})</TabsTrigger>
            <TabsTrigger value="submitted">Submitted ({submitted.length})</TabsTrigger>
            <TabsTrigger value="evaluated">Evaluated ({evaluated.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="todo">
            <AssignmentList items={todo} empty="Nothing to do – you're all caught up!" />
          </TabsContent>
          <TabsContent value="submitted">
            <AssignmentList items={submitted} empty="You haven't submitted anything that's awaiting evaluation." />
          </TabsContent>
          <TabsContent value="evaluated">
            <AssignmentList items={evaluated} empty="No evaluated assignments yet." />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

function AssignmentList({ items, empty }: { items: StudentAssignment[]; empty: string }) {
  if (items.length === 0) return <EmptyState icon={ClipboardList} title={empty} />;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {items.map((assignment) => {
        const due = dueInfo(assignment.dueDate);
        const pending = assignment.status === 'pending';
        const closed = pending && due.overdue && !assignment.allowLateSubmissions;
        return (
          <Link key={assignment.id} to={`/student/assignments/${assignment.id}`} className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Card className={cn('h-full p-4 transition-shadow hover:shadow-md', pending && due.overdue && 'border-destructive/40')}>
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium leading-snug">{assignment.title}</p>
                <StatusBadge status={assignment.status} className="shrink-0" />
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{assignment.description}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span
                  className={cn(
                    'flex items-center gap-1',
                    pending && due.overdue ? 'font-medium text-destructive' : pending && due.soon ? 'font-medium text-warning' : 'text-muted-foreground',
                  )}
                >
                  {pending && due.overdue ? <AlertTriangle className="h-3.5 w-3.5" /> : <CalendarClock className="h-3.5 w-3.5" />}
                  {pending ? (closed ? 'Deadline passed' : due.label) : `Due ${formatDateTime(assignment.dueDate)}`}
                </span>
                {assignment.attachments.length > 0 && (
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Paperclip className="h-3.5 w-3.5" /> {assignment.attachments.length}
                  </span>
                )}
                {assignment.status === 'evaluated' && assignment.submission?.marks !== undefined && (
                  <span className="ml-auto rounded-md bg-success/10 px-2 py-0.5 text-sm font-semibold text-success">
                    {assignment.submission.marks}/{assignment.maxMarks}
                  </span>
                )}
              </div>
            </Card>
          </Link>
        );
      })}
    </div>
  );
}
