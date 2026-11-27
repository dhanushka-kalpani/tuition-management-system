import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, KeyRound, MoreHorizontal, Pencil, Plus, Power, UserRound, Users } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/page-header';
import { SearchInput } from '@/components/search-input';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/states';
import { StatusBadge } from '@/components/status-badge';
import { StudentAvatar } from '@/components/student-avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { useDebounce } from '@/hooks/use-debounce';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { Student, StudentStatus } from '@/types/api';
import { formatDate } from '@/utils/format';
import { StudentFormDialog } from './student-form-dialog';
import { TemporaryPasswordDialog } from './temporary-password-dialog';

const PAGE_SIZE = 15;

/** Teacher's student directory: search, filter, register, edit and (de)activate. */
export default function StudentsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | StudentStatus>('all');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Student | undefined>();
  const [credentials, setCredentials] = useState<{ name: string; login: string; password: string } | null>(null);
  const debouncedSearch = useDebounce(search);

  const params = { search: debouncedSearch, status: status === 'all' ? undefined : status, page, pageSize: PAGE_SIZE };
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: queryKeys.students(params),
    queryFn: () => api.getPage<Student[]>('/students', params),
    placeholderData: keepPreviousData,
  });

  const toggleStatus = useApiMutation({
    mutationFn: (student: Student) => api.patch(`/students/${student.id}/status`, { status: student.status === 'active' ? 'inactive' : 'active' }),
    invalidate: [['students'], ['dashboard']],
    successMessage: 'Student status updated',
  });

  const resetPassword = useApiMutation({
    mutationFn: (student: Student) => api.post<{ temporaryPassword: string }>(`/students/${student.id}/reset-password`, {}),
    onSuccess: (result, student) => setCredentials({ name: student.fullName, login: student.email, password: result.temporaryPassword }),
  });

  const openCreate = () => {
    setEditing(undefined);
    setFormOpen(true);
  };

  return (
    <div>
      <PageHeader
        title="Students"
        description={data ? `${data.meta.total} student${data.meta.total === 1 ? '' : 's'}` : 'Manage registrations and profiles'}
        actions={
          <Button onClick={openCreate}>
            <Plus /> Register student
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchInput
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          placeholder="Search by name, email, ID or phone…"
          className="flex-1"
        />
        <Select
          value={status}
          onValueChange={(value) => {
            setStatus(value as typeof status);
            setPage(1);
          }}
        >
          <SelectTrigger className="sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All students</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <TableSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data!.data.length === 0 ? (
        <EmptyState
          icon={Users}
          title={search || status !== 'all' ? 'No students match your filters' : 'No students yet'}
          description={search || status !== 'all' ? 'Try a different search.' : 'Register your first student to get started.'}
          action={!search && status === 'all' ? <Button onClick={openCreate}><Plus /> Register student</Button> : undefined}
        />
      ) : (
        <Card className={isFetching ? 'opacity-70 transition-opacity' : undefined}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Student ID</TableHead>
                <TableHead className="hidden md:table-cell">Contact</TableHead>
                <TableHead className="hidden lg:table-cell">Grade</TableHead>
                <TableHead className="hidden lg:table-cell">Enrolled</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data!.data.map((student) => (
                <TableRow key={student.id} className="cursor-pointer" onClick={() => navigate(`/teacher/students/${student.id}`)}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <StudentAvatar studentId={student.id} name={student.fullName} hasAvatar={Boolean(student.avatarFileId)} version={student.updatedAt} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{student.fullName}</p>
                        <p className="truncate text-xs text-muted-foreground">{student.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{student.studentCode}</TableCell>
                  <TableCell className="hidden md:table-cell text-muted-foreground">{student.phone ?? '—'}</TableCell>
                  <TableCell className="hidden lg:table-cell">{student.grade ?? '—'}</TableCell>
                  <TableCell className="hidden lg:table-cell text-muted-foreground">{formatDate(student.enrollmentDate)}</TableCell>
                  <TableCell>
                    <StatusBadge status={student.status} />
                  </TableCell>
                  <TableCell onClick={(event) => event.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={`Actions for ${student.fullName}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => navigate(`/teacher/students/${student.id}`)}>
                          <UserRound /> View profile
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => {
                            setEditing(student);
                            setFormOpen(true);
                          }}
                        >
                          <Pencil /> Edit details
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => resetPassword.mutate(student)}>
                          <KeyRound /> Reset password
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => toggleStatus.mutate(student)} className={student.status === 'active' ? 'text-destructive focus:text-destructive' : undefined}>
                          <Power /> {student.status === 'active' ? 'Deactivate' : 'Activate'}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {data!.meta.totalPages > 1 && (
            <div className="flex items-center justify-between border-t px-4 py-3 text-sm">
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

      <StudentFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        student={editing}
        onRegistered={({ student, temporaryPassword }) => {
          if (temporaryPassword) setCredentials({ name: student.fullName, login: student.email, password: temporaryPassword });
        }}
      />
      <TemporaryPasswordDialog credentials={credentials} onClose={() => setCredentials(null)} />
    </div>
  );
}
