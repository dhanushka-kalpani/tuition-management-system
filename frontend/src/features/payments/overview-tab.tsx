import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Banknote, CalendarRange, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/components/chart-card';
import { StatCard } from '@/components/stat-card';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useCurrency } from '@/hooks/use-settings';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { PaymentSummary } from '@/types/api';
import { axisProps, chartColors, tooltipStyle } from '@/utils/chart-theme';
import { formatCompactCurrency, formatCurrency, formatMonth, humanise } from '@/utils/format';
import { RecordPaymentDialog } from './payment-dialogs';

const STATUS_SLICES = [
  { key: 'paid', label: 'Paid', color: chartColors.success },
  { key: 'partially-paid', label: 'Partially paid', color: chartColors.warning },
  { key: 'pending', label: 'Pending', color: chartColors.sky },
  { key: 'overdue', label: 'Overdue', color: chartColors.destructive },
] as const;

/** Financial overview: headline figures, collection trends and who still owes money. */
export function OverviewTab() {
  const currency = useCurrency();
  const [recordFor, setRecordFor] = useState<string | null>(null);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.paymentSummary(),
    queryFn: () => api.get<PaymentSummary>('/payments/summary'),
  });

  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;

  const money = (value: number) => formatCurrency(value, data.currency || currency);
  const statusData = STATUS_SLICES.map((slice) => ({ ...slice, value: data.statusCounts[slice.key] ?? 0 })).filter((s) => s.value > 0);
  const monthly = data.collectedByMonth.map((m) => ({ ...m, label: formatMonth(m.month) }));
  const methods = data.byMethod.map((m) => ({ ...m, label: humanise(m.method) })).sort((a, b) => b.amount - a.amount);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Collected this month" value={formatCompactCurrency(data.collectedThisMonth, data.currency)} icon={CalendarRange} tone="primary" hint={money(data.collectedThisMonth)} />
        <StatCard label="Total collected" value={formatCompactCurrency(data.totalCollected, data.currency)} icon={Banknote} tone="success" hint={money(data.totalCollected)} />
        <StatCard label="Outstanding" value={formatCompactCurrency(data.outstanding, data.currency)} icon={Wallet} tone="warning" hint={`${data.studentsWithOutstanding.length} student(s) owing`} />
        <StatCard label="Overdue" value={formatCompactCurrency(data.overdue, data.currency)} icon={AlertTriangle} tone="destructive" hint={`${data.statusCounts.overdue} overdue fee(s)`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard title="Collections by month" description="Payments received over the last 12 months" className="lg:col-span-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly} margin={{ left: -8, right: 8 }}>
              <CartesianGrid vertical={false} stroke={chartColors.grid} strokeDasharray="3 3" />
              <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" />
              <YAxis {...axisProps} tickFormatter={(v: number) => formatCompactCurrency(v, '').trim()} width={48} />
              <Tooltip {...tooltipStyle} formatter={(value: number) => [money(value), 'Collected']} />
              <Bar dataKey="amount" fill={chartColors.primary} radius={[6, 6, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Fee status" description="All fees by payment status">
          {statusData.length === 0 ? (
            <EmptyState title="No fees yet" className="h-full border-0" />
          ) : (
            <div className="flex h-full flex-col">
              <div className="min-h-0 flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={statusData} dataKey="value" nameKey="label" innerRadius="55%" outerRadius="85%" paddingAngle={2} strokeWidth={0}>
                      {statusData.map((slice) => (
                        <Cell key={slice.key} fill={slice.color} />
                      ))}
                    </Pie>
                    <Tooltip {...tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-2 text-xs">
                {statusData.map((slice) => (
                  <span key={slice.key} className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: slice.color }} />
                    {slice.label} <span className="ml-auto font-medium">{slice.value}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Students with outstanding balances</CardTitle>
            <CardDescription>Sorted by amount owed</CardDescription>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            {data.studentsWithOutstanding.length === 0 ? (
              <EmptyState title="Everyone is paid up" description="No outstanding balances right now." className="mx-5 mb-3" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Student</TableHead>
                    <TableHead className="text-right">Outstanding</TableHead>
                    <TableHead className="text-right">Overdue</TableHead>
                    <TableHead className="hidden text-right sm:table-cell">Fees</TableHead>
                    <TableHead className="pr-5 text-right">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.studentsWithOutstanding.map((row) => (
                    <TableRow key={row.studentId}>
                      <TableCell className="pl-5">
                        <p className="font-medium">{row.fullName}</p>
                        <p className="text-xs text-muted-foreground">{row.studentCode}</p>
                      </TableCell>
                      <TableCell className="text-right font-medium">{money(row.outstanding)}</TableCell>
                      <TableCell className={row.overdue > 0 ? 'text-right text-destructive' : 'text-right text-muted-foreground'}>{money(row.overdue)}</TableCell>
                      <TableCell className="hidden text-right sm:table-cell">{row.charges}</TableCell>
                      <TableCell className="pr-5 text-right">
                        <Button size="sm" variant="outline" onClick={() => setRecordFor(row.studentId)}>
                          Record payment
                        </Button>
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
            <CardTitle>By payment method</CardTitle>
            <CardDescription>All payments received</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {methods.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No payments recorded yet</p>}
            {methods.map((m) => {
              const share = data.totalCollected > 0 ? (m.amount / data.totalCollected) * 100 : 0;
              return (
                <div key={m.method} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span>{m.label}</span>
                    <span className="font-medium">{money(m.amount)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${share}%` }} />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <RecordPaymentDialog open={recordFor !== null} onOpenChange={(open) => !open && setRecordFor(null)} studentId={recordFor ?? undefined} />
    </div>
  );
}
