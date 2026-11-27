import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock, CheckCircle2, Download, Receipt, Wallet } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/states';
import { StatusBadge } from '@/components/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/contexts/auth-context';
import { errorMessage } from '@/hooks/use-api-mutation';
import { useCurrency } from '@/hooks/use-settings';
import { api, downloadFile } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { StudentAccount } from '@/types/api';
import { cn } from '@/utils/cn';
import { formatCurrency, formatDate, formatMonth, humanise } from '@/utils/format';

/** Student's read-only payment statement. */
export default function StudentPaymentsPage() {
  const { user } = useAuth();
  const currency = useCurrency();
  const [downloading, setDownloading] = useState(false);
  const studentId = user?.userId ?? '';
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.studentAccount(studentId),
    queryFn: () => api.get<StudentAccount>(`/payments/students/${studentId}/account`),
    enabled: Boolean(studentId),
  });

  const downloadStatement = async () => {
    setDownloading(true);
    try {
      await downloadFile('/reports/payments', { format: 'pdf' }, 'payment-statement.pdf');
      toast.success('Statement downloaded');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDownloading(false);
    }
  };

  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;

  const money = (value: number) => formatCurrency(value, currency);
  const { totals, nextDue } = data;

  return (
    <>
      <PageHeader
        title="Payments"
        description="Your class fees, payments and balances."
        actions={
          <Button variant="outline" onClick={downloadStatement} disabled={downloading}>
            <Download /> {downloading ? 'Preparing…' : 'Download statement'}
          </Button>
        }
      />

      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total charged" value={money(totals.totalCharged)} icon={Receipt} tone="primary" />
          <StatCard label="Paid" value={money(totals.totalPaid)} icon={CheckCircle2} tone="success" />
          <StatCard label="Outstanding" value={money(totals.outstanding)} icon={Wallet} tone="warning" />
          <StatCard label="Overdue" value={money(totals.overdue)} icon={AlertTriangle} tone={totals.overdue > 0 ? 'destructive' : 'muted'} />
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card className={cn('lg:col-span-2', nextDue && 'border-primary/30 bg-gradient-to-br from-primary/5 to-transparent')}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="h-5 w-5 text-primary" /> Next payment due
              </CardTitle>
            </CardHeader>
            <CardContent>
              {nextDue ? (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-3xl font-semibold tracking-tight">{money(nextDue.balance)}</p>
                    <p className="text-sm text-muted-foreground">
                      {nextDue.description} · due {formatDate(nextDue.dueDate)}
                    </p>
                  </div>
                  <StatusBadge status={nextDue.status} />
                </div>
              ) : totals.overdue > 0 ? (
                <p className="text-sm text-destructive">You have overdue fees. Please settle them with your teacher.</p>
              ) : (
                <p className="text-sm text-muted-foreground">Nothing due right now – you&apos;re all paid up. 🎉</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Class fees</CardTitle>
              <CardDescription>Fees that apply to this class</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {data.feePlans.length === 0 && <p className="text-sm text-muted-foreground">No fee plans published.</p>}
              {data.feePlans.map((plan) => (
                <div key={plan.id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{plan.name}</p>
                    <p className="text-xs text-muted-foreground">{humanise(plan.frequency)}</p>
                  </div>
                  <span className="whitespace-nowrap text-sm font-semibold">{money(plan.amount)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Fees</CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            {data.charges.length === 0 ? (
              <EmptyState icon={Receipt} title="No fees yet" className="mx-5 mb-3" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Description</TableHead>
                    <TableHead className="hidden sm:table-cell">Due</TableHead>
                    <TableHead className="min-w-36">Paid</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                    <TableHead className="pr-5">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.charges.map((charge) => (
                    <TableRow key={charge.id}>
                      <TableCell className="pl-5">
                        <p className="font-medium">{charge.description}</p>
                        {charge.period && <p className="text-xs text-muted-foreground">{formatMonth(charge.period)}</p>}
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap sm:table-cell">{formatDate(charge.dueDate)}</TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          <Progress value={charge.amount > 0 ? (charge.paid / charge.amount) * 100 : 0} indicatorClassName={charge.status === 'paid' ? 'bg-success' : undefined} />
                          <p className="text-xs text-muted-foreground">
                            {money(charge.paid)} of {money(charge.amount)}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right font-medium">{money(charge.balance)}</TableCell>
                      <TableCell className="pr-5">
                        <StatusBadge status={charge.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payment history</CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            {data.payments.length === 0 ? (
              <EmptyState title="No payments recorded yet" className="mx-5 mb-3" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Date</TableHead>
                    <TableHead>For</TableHead>
                    <TableHead className="hidden sm:table-cell">Method</TableHead>
                    <TableHead className="hidden md:table-cell">Reference</TableHead>
                    <TableHead className="pr-5 text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.payments.map((payment) => (
                    <TableRow key={payment.id}>
                      <TableCell className="whitespace-nowrap pl-5">{formatDate(payment.paidOn)}</TableCell>
                      <TableCell>{payment.chargeDescription}</TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <Badge variant="secondary">{humanise(payment.method)}</Badge>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground md:table-cell">{payment.reference ?? '—'}</TableCell>
                      <TableCell className="whitespace-nowrap pr-5 text-right font-medium">{money(payment.amount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
