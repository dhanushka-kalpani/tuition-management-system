import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus, Receipt, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/states';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { useCurrency } from '@/hooks/use-settings';
import { useStudentOptions } from '@/hooks/use-student-options';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { Charge } from '@/types/api';
import { formatCurrency, formatDate, formatMonth, humanise } from '@/utils/format';
import { ALL, CHARGE_STATUSES, fromFilter } from './constants';
import { ChargeDialog, GenerateChargesDialog } from './payment-dialogs';

/** Fees (amounts owed) with filters, plus creating, generating, editing and deleting them. */
export function ChargesTab() {
  const currency = useCurrency();
  const { data: students = [] } = useStudentOptions();
  const [studentId, setStudentId] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [period, setPeriod] = useState('');
  const [dialog, setDialog] = useState<'add' | 'generate' | null>(null);
  const [editing, setEditing] = useState<Charge | null>(null);

  const params = { studentId: fromFilter(studentId), status: fromFilter(status), period: period || undefined };
  const { data: charges = [], isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.charges(params),
    queryFn: () => api.get<Charge[]>('/payments/charges', params),
  });
  const remove = useApiMutation({
    mutationFn: (id: string) => api.delete(`/payments/charges/${id}`),
    invalidate: [['payments'], ['dashboard']],
    successMessage: 'Fee deleted',
  });
  const money = (value: number) => formatCurrency(value, currency);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid gap-2 sm:grid-cols-3 lg:flex">
          <Select value={studentId} onValueChange={setStudentId}>
            <SelectTrigger className="lg:w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All students</SelectItem>
              {students.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.fullName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="lg:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All statuses</SelectItem>
              {CHARGE_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {humanise(s)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} className="lg:w-44" aria-label="Billing period" />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setDialog('generate')}>
            <Sparkles /> Generate monthly fees
          </Button>
          <Button onClick={() => setDialog('add')}>
            <Plus /> Add fee
          </Button>
        </div>
      </div>

      {isLoading ? (
        <TableSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : charges.length === 0 ? (
        <EmptyState icon={Receipt} title="No fees found" description="Generate monthly fees from a fee plan or add a one-off fee." />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Student</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="hidden md:table-cell">Due</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Paid</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pr-5">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {charges.map((charge) => (
                <TableRow key={charge.id}>
                  <TableCell className="pl-5 font-medium">{charge.studentName}</TableCell>
                  <TableCell>
                    <p>{charge.description}</p>
                    {charge.period && <p className="text-xs text-muted-foreground">{formatMonth(charge.period)}</p>}
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap md:table-cell">{formatDate(charge.dueDate)}</TableCell>
                  <TableCell className="whitespace-nowrap text-right">{money(charge.amount)}</TableCell>
                  <TableCell className="hidden whitespace-nowrap text-right text-muted-foreground sm:table-cell">{money(charge.paid)}</TableCell>
                  <TableCell className="whitespace-nowrap text-right font-medium">{money(charge.balance)}</TableCell>
                  <TableCell>
                    <StatusBadge status={charge.status} />
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" onClick={() => setEditing(charge)} aria-label="Edit fee">
                        <Pencil />
                      </Button>
                      <ConfirmDialog
                        trigger={
                          <Button variant="ghost" size="icon" aria-label="Delete fee">
                            <Trash2 className="text-destructive" />
                          </Button>
                        }
                        title="Delete this fee?"
                        description={`"${charge.description}" for ${charge.studentName} will be removed. Fees with recorded payments can't be deleted.`}
                        confirmLabel="Delete"
                        destructive
                        onConfirm={() => remove.mutateAsync(charge.id).catch(() => undefined)}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <ChargeDialog open={dialog === 'add'} onOpenChange={(open) => !open && setDialog(null)} />
      <GenerateChargesDialog open={dialog === 'generate'} onOpenChange={(open) => !open && setDialog(null)} />
      <ChargeDialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)} charge={editing} />
    </div>
  );
}
