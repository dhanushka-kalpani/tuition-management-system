import { useQuery } from '@tanstack/react-query';
import { Calendar, Camera, GraduationCap, KeyRound, Loader2, Mail, Phone, School, UserRound } from 'lucide-react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { IMAGE_ACCEPT } from '@/components/file-dropzone';
import { FormField } from '@/components/form-field';
import { PageHeader } from '@/components/page-header';
import { ErrorState, PageSkeleton } from '@/components/states';
import { StudentAvatar } from '@/components/student-avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/auth-context';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { api, toFormData } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { Student } from '@/types/api';
import { formatDate } from '@/utils/format';

function Detail({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value?: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 h-4 w-4 text-muted-foreground" />
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium">{value || '—'}</p>
      </div>
    </div>
  );
}

/** Student's own profile: details (read-only), profile picture and password. */
export default function ProfilePage() {
  const { user, refresh } = useAuth();
  const fileInput = useRef<HTMLInputElement>(null);
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const { data: student, isLoading, error, refetch } = useQuery({ queryKey: queryKeys.myProfile, queryFn: () => api.get<Student>('/students/me') });

  const uploadAvatar = useApiMutation({
    mutationFn: (file: File) => api.upload<Student>(`/students/${user!.userId}/avatar`, toFormData({}, { file })),
    invalidate: [queryKeys.myProfile],
    successMessage: 'Profile picture updated',
  });
  const changePassword = useApiMutation({
    mutationFn: () => api.post('/auth/change-password', { currentPassword: passwords.current || undefined, newPassword: passwords.next }),
    successMessage: 'Password changed',
    onSuccess: () => {
      setPasswords({ current: '', next: '', confirm: '' });
      refresh();
    },
  });

  if (isLoading) return <PageSkeleton stats={0} />;
  if (error || !student) return <ErrorState error={error} onRetry={refetch} />;

  const submitPassword = (event: FormEvent) => {
    event.preventDefault();
    if (passwords.next.length < 8) return setPasswordError('New password must be at least 8 characters');
    if (passwords.next !== passwords.confirm) return setPasswordError('Passwords do not match');
    setPasswordError(null);
    changePassword.mutate();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="My profile" description="Your details are managed by your teacher. Contact them to make changes." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="flex flex-col gap-6 p-6 sm:flex-row">
            <div className="flex flex-col items-center gap-3">
              <div className="relative">
                <StudentAvatar studentId={student.id} name={student.fullName} hasAvatar={Boolean(student.avatarFileId)} version={student.updatedAt} className="h-24 w-24 text-2xl" />
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow"
                  aria-label="Change profile picture"
                >
                  {uploadAvatar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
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
            </div>
            <div className="grid flex-1 gap-4 sm:grid-cols-2">
              <Detail icon={Mail} label="Email" value={student.email} />
              <Detail icon={Phone} label="Contact number" value={student.phone} />
              <Detail icon={Calendar} label="Enrolled" value={formatDate(student.enrollmentDate)} />
              <Detail icon={GraduationCap} label="Grade" value={student.grade} />
              <Detail icon={School} label="School" value={student.school} />
              <Detail icon={UserRound} label="Guardian" value={student.guardianName} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" /> {user?.hasPassword ? 'Change password' : 'Set a password'}
            </CardTitle>
            <CardDescription>{user?.hasPassword ? 'Use at least 8 characters.' : 'Lets you sign in without Google.'}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitPassword} className="space-y-3">
              {user?.hasPassword && (
                <FormField label="Current password" htmlFor="current">
                  <Input id="current" type="password" autoComplete="current-password" value={passwords.current} onChange={(e) => setPasswords({ ...passwords, current: e.target.value })} required />
                </FormField>
              )}
              <FormField label="New password" htmlFor="next">
                <Input id="next" type="password" autoComplete="new-password" value={passwords.next} onChange={(e) => setPasswords({ ...passwords, next: e.target.value })} required />
              </FormField>
              <FormField label="Confirm new password" htmlFor="confirm" error={passwordError ?? undefined}>
                <Input id="confirm" type="password" autoComplete="new-password" value={passwords.confirm} onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })} required />
              </FormField>
              <Button type="submit" className="w-full" disabled={changePassword.isPending}>
                {changePassword.isPending && <Loader2 className="animate-spin" />} Update password
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
