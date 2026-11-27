import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Cloud, DatabaseBackup, HardDrive, Loader2, RotateCcw, Save, XCircle } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormField } from '@/components/form-field';
import { PageHeader } from '@/components/page-header';
import { ErrorState, TableSkeleton } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { useSettings } from '@/hooks/use-settings';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { BackupInfo, ClassSettings, StorageStatus } from '@/types/api';
import { formatDateTime, formatFileSize } from '@/utils/format';

type SettingsForm = Pick<ClassSettings, 'className' | 'currency' | 'lowAttendanceThreshold' | 'passMark' | 'paymentReminderDays'>;

function ClassSettingsCard() {
  const { data: settings } = useSettings();
  const [form, setForm] = useState<SettingsForm | null>(null);
  useEffect(() => {
    if (settings) setForm({ className: settings.className, currency: settings.currency, lowAttendanceThreshold: settings.lowAttendanceThreshold, passMark: settings.passMark, paymentReminderDays: settings.paymentReminderDays });
  }, [settings]);

  const save = useApiMutation({
    mutationFn: (values: SettingsForm) => api.put<ClassSettings>('/settings', values),
    invalidate: [queryKeys.settings, ['dashboard'], ['academics'], ['attendance']],
    successMessage: 'Settings saved',
  });

  if (!form) return <TableSkeleton rows={3} />;
  const setNumber = (key: keyof SettingsForm) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: Number(e.target.value) });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(form);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Class settings</CardTitle>
        <CardDescription>Used across dashboards, reports and reminders.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <FormField label="Class name" htmlFor="className" className="sm:col-span-2">
            <Input id="className" value={form.className} onChange={(e) => setForm({ ...form, className: e.target.value })} required minLength={2} />
          </FormField>
          <FormField label="Currency (ISO code)" htmlFor="currency" hint="e.g. LKR, USD, AED">
            <Input id="currency" value={form.currency} maxLength={3} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} required />
          </FormField>
          <FormField label="Pass mark (%)" htmlFor="passMark">
            <Input id="passMark" type="number" min={0} max={100} value={form.passMark} onChange={setNumber('passMark')} />
          </FormField>
          <FormField label="Low attendance threshold (%)" htmlFor="lowAttendanceThreshold" hint="Students below this are flagged.">
            <Input id="lowAttendanceThreshold" type="number" min={0} max={100} value={form.lowAttendanceThreshold} onChange={setNumber('lowAttendanceThreshold')} />
          </FormField>
          <FormField label="Payment reminder (days before due)" htmlFor="paymentReminderDays">
            <Input id="paymentReminderDays" type="number" min={0} max={30} value={form.paymentReminderDays} onChange={setNumber('paymentReminderDays')} />
          </FormField>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Save settings
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function StorageCard() {
  const { data, isLoading } = useQuery({ queryKey: queryKeys.storageStatus, queryFn: () => api.get<StorageStatus>('/system/storage') });
  const isDrive = data?.driver === 'google-drive';
  return (
    <Card>
      <CardHeader>
        <CardTitle>Data storage</CardTitle>
        <CardDescription>Where records and uploaded files are kept.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading || !data ? (
          <TableSkeleton rows={2} />
        ) : (
          <>
            <div className="flex items-center gap-3 rounded-lg border p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">{isDrive ? <Cloud className="h-5 w-5" /> : <HardDrive className="h-5 w-5" />}</div>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{isDrive ? 'Google Drive' : 'Local disk (development)'}</p>
                <p className="truncate text-xs text-muted-foreground">{data.location}</p>
              </div>
              {data.connected ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" /> Connected
                </Badge>
              ) : (
                <Badge variant="destructive">
                  <XCircle className="h-3 w-3" /> Not connected
                </Badge>
              )}
            </div>
            {data.message && <p className="text-sm text-muted-foreground">{data.message}</p>}
            {isDrive && (
              <Button variant="outline" asChild>
                <a href="/api/auth/google?as=teacher&consent=1">
                  <Cloud /> Reconnect Google Drive
                </a>
              </Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function BackupsCard() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: queryKeys.backups, queryFn: () => api.get<BackupInfo[]>('/system/backups') });
  const create = useApiMutation({ mutationFn: () => api.post<BackupInfo>('/system/backups'), invalidate: [queryKeys.backups], successMessage: 'Backup created' });
  const restore = useApiMutation({
    mutationFn: (id: string) => api.post<{ restoredCollections: string[] }>(`/system/backups/${id}/restore`),
    invalidate: [[]], // everything may have changed
    successMessage: (result) => `Restored ${result.restoredCollections.length} collections`,
  });

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-2 space-y-0">
        <div className="space-y-1">
          <CardTitle>Backups</CardTitle>
          <CardDescription>Automatic daily backups plus on-demand snapshots. A safety backup is taken before every restore.</CardDescription>
        </div>
        <Button onClick={() => create.mutate()} disabled={create.isPending}>
          {create.isPending ? <Loader2 className="animate-spin" /> : <DatabaseBackup />} Back up now
        </Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <TableSkeleton rows={3} />
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data!.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No backups yet</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Created</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Size</TableHead>
                <TableHead className="w-28" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data!.map((backup) => {
                const kind = backup.name.match(/-(manual|scheduled|pre-restore)\.json$/)?.[1] ?? 'backup';
                return (
                  <TableRow key={backup.id}>
                    <TableCell className="whitespace-nowrap">{backup.createdAt ? formatDateTime(backup.createdAt) : backup.name}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="capitalize">
                        {kind.replace('-', ' ')}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground">{backup.size ? formatFileSize(backup.size) : '—'}</TableCell>
                    <TableCell className="text-right">
                      <ConfirmDialog
                        trigger={
                          <Button variant="ghost" size="sm">
                            <RotateCcw /> Restore
                          </Button>
                        }
                        title="Restore this backup?"
                        description="All current records will be replaced with the contents of this backup. A safety backup of the current data is taken first."
                        confirmLabel="Restore"
                        destructive
                        onConfirm={() => restore.mutateAsync(backup.id)}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

/** Teacher settings: class preferences, storage connection and backup/restore. */
export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Class preferences, data storage and backups." />
      <div className="grid gap-6 lg:grid-cols-2">
        <ClassSettingsCard />
        <StorageCard />
      </div>
      <BackupsCard />
    </div>
  );
}
