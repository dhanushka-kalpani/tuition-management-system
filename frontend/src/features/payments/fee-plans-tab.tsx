import { useQuery } from '@tanstack/react-query';
import { Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { useCurrency } from '@/hooks/use-settings';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { FeePlan } from '@/types/api';
import { formatCurrency, humanise } from '@/utils/format';
import { FeePlanDialog } from './payment-dialogs';

/** Standard class fees that can be billed to students. */
export function FeePlansTab() {
  const currency = useCurrency();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<FeePlan | null>(null);
  const { data: plans = [], isLoading, error, refetch } = useQuery({ queryKey: queryKeys.feePlans, queryFn: () => api.get<FeePlan[]>('/payments/fee-plans') });
  const remove = useApiMutation({
    mutationFn: (id: string) => api.delete(`/payments/fee-plans/${id}`),
    invalidate: [['payments']],
    successMessage: 'Fee plan deleted',
  });

  const openEditor = (plan: FeePlan | null) => {
    setEditing(plan);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => openEditor(null)}>
          <Plus /> New fee plan
        </Button>
      </div>
      {isLoading ? (
        <TableSkeleton rows={3} />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : plans.length === 0 ? (
        <EmptyState icon={Layers} title="No fee plans yet" description="Create a plan such as “Monthly class fee” to bill students quickly." />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Name</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="hidden sm:table-cell">Frequency</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pr-5">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {plans.map((plan) => (
                <TableRow key={plan.id}>
                  <TableCell className="pl-5">
                    <p className="font-medium">{plan.name}</p>
                    {plan.description && <p className="line-clamp-1 text-xs text-muted-foreground">{plan.description}</p>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right font-medium">{formatCurrency(plan.amount, currency)}</TableCell>
                  <TableCell className="hidden sm:table-cell">{humanise(plan.frequency)}</TableCell>
                  <TableCell>
                    <Badge variant={plan.active ? 'success' : 'secondary'}>{plan.active ? 'Active' : 'Inactive'}</Badge>
                  </TableCell>
                  <TableCell className="pr-5">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" onClick={() => openEditor(plan)} aria-label={`Edit ${plan.name}`}>
                        <Pencil />
                      </Button>
                      <ConfirmDialog
                        trigger={
                          <Button variant="ghost" size="icon" aria-label={`Delete ${plan.name}`}>
                            <Trash2 className="text-destructive" />
                          </Button>
                        }
                        title="Delete fee plan?"
                        description="Plans that have already been billed can't be deleted – deactivate them instead."
                        confirmLabel="Delete"
                        destructive
                        onConfirm={() => remove.mutateAsync(plan.id).catch(() => undefined)}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      <FeePlanDialog open={dialogOpen} onOpenChange={setDialogOpen} plan={editing} />
    </div>
  );
}
