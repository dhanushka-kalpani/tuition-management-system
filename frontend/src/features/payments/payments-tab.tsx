import { useQuery } from '@tanstack/react-query';
import { Banknote, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/states';
import { Badge } from '@/components/ui/badge';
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
import type { Payment } from '@/types/api';
import { formatCurrency, formatDate, humanise } from '@/utils/format';
import { ALL, fromFilter, PAYMENT_METHODS } from './constants';
import { EditPaymentDialog, RecordPaymentDialog } from './payment-dialogs';

/** Payment history with filters, plus recording, editing and deleting payments. */
export function PaymentsTab() {
  const currency = useCurrency();
  const { data: students = [] } = useStudentOptions();
  const [studentId, setStudentId] = useState(ALL);
  const [method, setMethod] = useState(ALL);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [recording, setRecording] = useState(false);
  const [editing, setEditing] = useState<Payment | null>(null);

  const params = { studentId: fromFilter(studentId), method: fromFilter(method), from: from || undefined, to: to || undefined };
  const { data: payments = [], isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.paymentRecords(params),
    queryFn: () => api.get<Payment[]>('/payments/records', params),
  });
  const remove = useApiMutation({
    mutationFn: (id: string) => api.delete(`/payments/records/${id}`),
    invalidate: [['payments'], ['dashboard']],
    successMessage: 'Payment deleted',
  });
  const total = payments.reduce((sum, p) => sum + p.amount, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid gap-2 sm:grid-cols-2 lg:flex">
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
          <Select value={method} onValueChange={setMethod}>
            <SelectTrigger className="lg:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All methods</SelectItem>
              {PAYMENT_METHODS.map((m) => (
                <SelectItem key={m} value={m}>
                  {humanise(m)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" className="lg:w-40" />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" className="lg:w-40" />
        </div>
        <Button onClick={() => setRecording(true)}>
          <Plus /> Record payment
        </Button>
      </div>

      {isLoading ? (
        <TableSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : payments.length === 0 ? (
        <EmptyState icon={Banknote} title="No payments found" description="Recorded payments will appear here." />
      ) : (
        <Card>
          <div className="flex items-center justify-between border-b px-5 py-3 text-sm">
            <span className="text-muted-foreground">{payments.length} payment(s)</span>
            <span>
              Total <span className="font-semibold">{formatCurrency(total, currency)}</span>
            </span>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Date</TableHead>
                <TableHead>Student</TableHead>
                <TableHead className="hidden md:table-cell">For</TableHead>
                <TableHead className="hidden sm:table-cell">Method</TableHead>
                <TableHead className="hidden lg:table-cell">Reference</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="pr-5">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell className="whitespace-nowrap pl-5">{formatDate(payment.paidOn)}</TableCell>
                  <TableCell className="font-medium">{payment.studentName}</TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{payment.chargeDescription}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Badge variant="secondary">{humanise(payment.method)}</Badge>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">{payment.reference ?? '—'}</TableCell>
                  <TableCell className="whitespace-nowrap text-right font-medium">{formatCurrency(payment.amount, currency)}</TableCell>
                  <TableCell className="pr-5 text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" onClick={() => setEditing(payment)} aria-label="Edit payment">
                        <Pencil />
                      </Button>
                      <ConfirmDialog
                        trigger={
                          <Button variant="ghost" size="icon" aria-label="Delete payment">
                            <Trash2 className="text-destructive" />
                          </Button>
                        }
                        title="Delete this payment?"
                        description={`${formatCurrency(payment.amount, currency)} from ${payment.studentName} will be removed and the fee balance increases again.`}
                        confirmLabel="Delete"
                        destructive
                        onConfirm={() => remove.mutateAsync(payment.id).catch(() => undefined)}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <RecordPaymentDialog open={recording} onOpenChange={setRecording} studentId={fromFilter(studentId)} />
      <EditPaymentDialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)} payment={editing} />
    </div>
  );
}
