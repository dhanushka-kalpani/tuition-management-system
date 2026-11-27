import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Calendar, Camera, GraduationCap, KeyRound, Mail, MessageSquare, Pencil, Phone, Power, School, UserRound } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { IMAGE_ACCEPT } from '@/components/file-dropzone';
import { PageHeader } from '@/components/page-header';
import { ErrorState, PageSkeleton } from '@/components/states';
import { StatusBadge } from '@/components/status-badge';
import { StudentAvatar } from '@/components/student-avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api, toFormData } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { Student } from '@/types/api';
import { formatDate } from '@/utils/format';
import { AcademicTab, AssignmentsTab, AttendanceTab, PaymentsTab } from './profile-tabs';
import { StudentFormDialog } from './student-form-dialog';
import { TemporaryPasswordDialog } from './temporary-password-dialog';

function Detail({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value?: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium">{value || '—'}</p>
      </div>
    </div>
  );
}

/** Full student profile for the teacher: details plus academic, attendance, assignment and payment history. */
export default function StudentProfilePage() {
  const { id = '' } = useParams();
  const [editOpen, setEditOpen] = useState(false);
  const [credentials, setCredentials] = useState<{ name: string; login: string; password: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const { data: student, isLoading, error, refetch } = useQuery({ queryKey: queryKeys.student(id), queryFn: () => api.get<Student>(`/students/${id}`) });

  const uploadAvatar = useApiMutation({
    mutationFn: (file: File) => api.upload<Student>(`/students/${id}/avatar`, toFormData({}, { file })),
    invalidate: [['students']],
    successMessage: 'Profile picture updated',
  });
  const toggleStatus = useApiMutation({
    mutationFn: () => api.patch(`/students/${id}/status`, { status: student?.status === 'active' ? 'inactive' : 'active' }),
    invalidate: [['students'], ['dashboard']],
    successMessage: 'Status updated',
  });
  const resetPassword = useApiMutation({
    mutationFn: () => api.post<{ temporaryPassword: string }>(`/students/${id}/reset-password`, {}),
    onSuccess: (result) => student && setCredentials({ name: student.fullName, login: student.email, password: result.temporaryPassword }),
  });

  if (isLoading) return <PageSkeleton stats={0} />;
  if (error || !student) return <ErrorState error={error} onRetry={refetch} />;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link to="/teacher/students" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> All students
          </Link>
        }
        title="Student profile"
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to={`/teacher/messages?student=${student.id}`}>
                <MessageSquare /> Message
              </Link>
            </Button>
            <Button variant="outline" onClick={() => resetPassword.mutate()}>
              <KeyRound /> Reset password
            </Button>
            <Button onClick={() => setEditOpen(true)}>
              <Pencil /> Edit
            </Button>
          </>
        }
      />

      <Card>
        <CardContent className="flex flex-col gap-6 p-6 md:flex-row">
          <div className="flex flex-col items-center gap-3 md:w-56">
            <div className="relative">
              <StudentAvatar studentId={student.id} name={student.fullName} hasAvatar={Boolean(student.avatarFileId)} version={student.updatedAt} className="h-24 w-24 text-2xl" />
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow"
                aria-label="Change profile picture"
              >
                <Camera className="h-4 w-4" />
              </button>
              <input
                ref={fileInput}
                type="file"
                accept={IMAGE_ACCEPT}
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) uploadAvatar.mutate(file);
                  event.target.value = '';
                }}
              />
            </div>
            <div className="text-center">
              <p className="text-lg font-semibold">{student.fullName}</p>
              <p className="font-mono text-xs text-muted-foreground">{student.studentCode}</p>
            </div>
            <StatusBadge status={student.status} />
            <ConfirmDialog
              trigger={
                <Button variant="ghost" size="sm" className={student.status === 'active' ? 'text-destructive' : undefined}>
                  <Power /> {student.status === 'active' ? 'Deactivate account' : 'Activate account'}
                </Button>
              }
              title={student.status === 'active' ? 'Deactivate this student?' : 'Activate this student?'}
              description={
                student.status === 'active'
                  ? 'They will be signed out immediately and can no longer access the portal. Their records are kept.'
                  : 'They will be able to sign in again.'
              }
              confirmLabel={student.status === 'active' ? 'Deactivate' : 'Activate'}
              destructive={student.status === 'active'}
              onConfirm={() => toggleStatus.mutateAsync()}
            />
          </div>
          <div className="grid flex-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Detail icon={Mail} label="Email" value={student.email} />
            <Detail icon={Phone} label="Contact number" value={student.phone} />
            <Detail icon={Calendar} label="Enrolled" value={formatDate(student.enrollmentDate)} />
            <Detail icon={GraduationCap} label="Grade" value={student.grade} />
            <Detail icon={School} label="School" value={student.school} />
            <Detail icon={UserRound} label="Guardian" value={student.guardianName ? `${student.guardianName}${student.guardianPhone ? ` · ${student.guardianPhone}` : ''}` : undefined} />
            {student.address && <Detail icon={UserRound} label="Address" value={student.address} />}
            {student.notes && (
              <div className="rounded-lg bg-muted/60 p-3 text-sm sm:col-span-2 lg:col-span-3">
                <p className="mb-1 text-xs text-muted-foreground">Notes</p>
                {student.notes}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="academic">
        <TabsList>
          <TabsTrigger value="academic">Academic</TabsTrigger>
          <TabsTrigger value="attendance">Attendance</TabsTrigger>
          <TabsTrigger value="assignments">Assignments</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
        </TabsList>
        <TabsContent value="academic">
          <AcademicTab studentId={student.id} />
        </TabsContent>
        <TabsContent value="attendance">
          <AttendanceTab studentId={student.id} />
        </TabsContent>
        <TabsContent value="assignments">
          <AssignmentsTab studentId={student.id} />
        </TabsContent>
        <TabsContent value="payments">
          <PaymentsTab studentId={student.id} />
        </TabsContent>
      </Tabs>

      <StudentFormDialog open={editOpen} onOpenChange={setEditOpen} student={student} />
      <TemporaryPasswordDialog credentials={credentials} onClose={() => setCredentials(null)} />
    </div>
  );
}
