import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { useCurrency } from '@/hooks/use-settings';
import { useStudentOptions } from '@/hooks/use-student-options';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { Charge, FeeFrequency, FeePlan, Payment, PaymentMethod } from '@/types/api';
import { formatCurrency, formatDate, humanise, todayKey } from '@/utils/format';
import { currentPeriod, FEE_FREQUENCIES, PAYMENT_METHODS } from './constants';

/** Every payments mutation can change dashboard figures too. */
const PAYMENT_KEYS = [['payments'], ['dashboard']];

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function StudentSelect({ value, onChange, disabled }: { value: string; onChange: (id: string) => void; disabled?: boolean }) {
  const { data: students = [] } = useStudentOptions();
  return (
    <Select value={value || undefined} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id="student">
        <SelectValue placeholder="Select a student" />
      </SelectTrigger>
      <SelectContent>
        {students.map((s) => (
          <SelectItem key={s.id} value={s.id}>
            {s.fullName} · {s.studentCode}
            {s.status === 'inactive' ? ' (inactive)' : ''}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function MethodSelect({ value, onChange }: { value: PaymentMethod; onChange: (method: PaymentMethod) => void }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as PaymentMethod)}>
      <SelectTrigger id="method">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PAYMENT_METHODS.map((method) => (
          <SelectItem key={method} value={method}>
            {humanise(method)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ─── Record payment ────────────────────────────────────────────────────────

/**
 * Records money received against one of a student's unpaid fees.
 * Reused from the Overview and Payments tabs; `studentId` preselects a student.
 * The form lives inside DialogContent, so it remounts (and resets) each time the dialog opens.
 */
export function RecordPaymentDialog({ open, onOpenChange, studentId }: DialogProps & { studentId?: string }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record payment</DialogTitle>
          <DialogDescription>Payments are always allocated to a specific fee.</DialogDescription>
        </DialogHeader>
        <RecordPaymentForm initialStudentId={studentId} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function RecordPaymentForm({ initialStudentId, onDone }: { initialStudentId?: string; onDone: () => void }) {
  const currency = useCurrency();
  const [studentId, setStudentId] = useState(initialStudentId ?? '');
  const [chargeId, setChargeId] = useState('');
  const [amount, setAmount] = useState('');
  const [paidOn, setPaidOn] = useState(todayKey());
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  const { data: charges = [], isLoading } = useQuery({
    queryKey: queryKeys.charges({ studentId }),
    queryFn: () => api.get<Charge[]>('/payments/charges', { studentId }),
    enabled: Boolean(studentId),
  });
  const unpaid = charges.filter((c) => c.balance > 0);
  const selected = unpaid.find((c) => c.id === chargeId);

  const record = useApiMutation({
    mutationFn: () =>
      api.post<Payment>('/payments/records', {
        studentId,
        chargeId,
        amount: Number(amount),
        paidOn,
        method,
        reference: reference || undefined,
        notes: notes || undefined,
      }),
    invalidate: PAYMENT_KEYS,
    successMessage: 'Payment recorded',
    onSuccess: onDone,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    record.mutate();
  };
  const amountNumber = Number(amount);
  const amountError = selected && amountNumber > selected.balance ? `Cannot exceed the balance of ${formatCurrency(selected.balance, currency)}` : undefined;

  return (
    <form onSubmit={submit} className="space-y-4">
      <FormField label="Student" htmlFor="student" required>
        <StudentSelect
          value={studentId}
          onChange={(id) => {
            setStudentId(id);
            setChargeId('');
            setAmount('');
          }}
        />
      </FormField>
      <FormField
        label="Fee"
        htmlFor="charge"
        required
        hint={studentId && !isLoading && unpaid.length === 0 ? 'This student has no unpaid fees. Add a charge first.' : undefined}
      >
        <Select
          value={chargeId || undefined}
          onValueChange={(id) => {
            setChargeId(id);
            const charge = unpaid.find((c) => c.id === id);
            if (charge) setAmount(String(charge.balance));
          }}
          disabled={!studentId || unpaid.length === 0}
        >
          <SelectTrigger id="charge">
            <SelectValue placeholder={studentId ? (isLoading ? 'Loading fees…' : 'Select a fee') : 'Select a student first'} />
          </SelectTrigger>
          <SelectContent>
            {unpaid.map((charge) => (
              <SelectItem key={charge.id} value={charge.id}>
                {charge.description} — balance {formatCurrency(charge.balance, currency)} (due {formatDate(charge.dueDate)})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={`Amount (${currency})`} htmlFor="amount" required error={amountError}>
          <Input id="amount" type="number" min="0.01" step="0.01" max={selected?.balance} value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </FormField>
        <FormField label="Paid on" htmlFor="paidOn" required>
          <Input id="paidOn" type="date" value={paidOn} max={todayKey()} onChange={(e) => setPaidOn(e.target.value)} required />
        </FormField>
        <FormField label="Method" htmlFor="method" required>
          <MethodSelect value={method} onChange={setMethod} />
        </FormField>
        <FormField label="Reference" htmlFor="reference" hint="Receipt or transfer number">
          <Input id="reference" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} />
        </FormField>
      </div>
      <FormField label="Notes" htmlFor="notes">
        <Textarea id="notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!chargeId || !amountNumber || Boolean(amountError) || record.isPending}>
          {record.isPending ? 'Saving…' : 'Record payment'}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ─── Edit payment ──────────────────────────────────────────────────────────

export function EditPaymentDialog({ open, onOpenChange, payment }: DialogProps & { payment: Payment | null }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit payment</DialogTitle>
          {payment && (
            <DialogDescription>
              {payment.studentName} · {payment.chargeDescription}
            </DialogDescription>
          )}
        </DialogHeader>
        {payment && <EditPaymentForm payment={payment} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function EditPaymentForm({ payment, onDone }: { payment: Payment; onDone: () => void }) {
  const currency = useCurrency();
  const [amount, setAmount] = useState(String(payment.amount));
  const [paidOn, setPaidOn] = useState(payment.paidOn);
  const [method, setMethod] = useState<PaymentMethod>(payment.method);
  const [reference, setReference] = useState(payment.reference ?? '');
  const [notes, setNotes] = useState(payment.notes ?? '');

  const save = useApiMutation({
    mutationFn: () => api.patch<Payment>(`/payments/records/${payment.id}`, { amount: Number(amount), paidOn, method, reference, notes }),
    invalidate: PAYMENT_KEYS,
    successMessage: 'Payment updated',
    onSuccess: onDone,
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      className="space-y-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={`Amount (${currency})`} htmlFor="edit-amount" required>
          <Input id="edit-amount" type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </FormField>
        <FormField label="Paid on" htmlFor="edit-paidOn" required>
          <Input id="edit-paidOn" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} required />
        </FormField>
        <FormField label="Method" htmlFor="method" required>
          <MethodSelect value={method} onChange={setMethod} />
        </FormField>
        <FormField label="Reference" htmlFor="edit-reference">
          <Input id="edit-reference" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} />
        </FormField>
      </div>
      <FormField label="Notes" htmlFor="edit-notes">
        <Textarea id="edit-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!Number(amount) || save.isPending}>
          {save.isPending ? 'Saving…' : 'Save changes'}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ─── Charges ───────────────────────────────────────────────────────────────

/** Creates a one-off fee for a student, or edits an existing one when `charge` is given. */
export function ChargeDialog({ open, onOpenChange, charge }: DialogProps & { charge?: Charge | null }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{charge ? 'Edit fee' : 'Add fee'}</DialogTitle>
          <DialogDescription>{charge ? `${charge.studentName ?? 'Student'} · ${charge.description}` : 'Create an amount owed by a student.'}</DialogDescription>
        </DialogHeader>
        <ChargeForm charge={charge ?? undefined} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function ChargeForm({ charge, onDone }: { charge?: Charge; onDone: () => void }) {
  const currency = useCurrency();
  const { data: plans = [] } = useQuery({ queryKey: queryKeys.feePlans, queryFn: () => api.get<FeePlan[]>('/payments/fee-plans') });
  const [studentId, setStudentId] = useState(charge?.studentId ?? '');
  const [feePlanId, setFeePlanId] = useState(charge?.feePlanId ?? '');
  const [description, setDescription] = useState(charge?.description ?? '');
  const [amount, setAmount] = useState(charge ? String(charge.amount) : '');
  const [dueDate, setDueDate] = useState(charge?.dueDate ?? todayKey());
  const [period, setPeriod] = useState(charge?.period ?? '');

  const save = useApiMutation({
    mutationFn: () => {
      const body = { description, amount: Number(amount), dueDate, period: period || undefined };
      return charge
        ? api.patch<Charge>(`/payments/charges/${charge.id}`, body)
        : api.post<Charge>('/payments/charges', { ...body, studentId, feePlanId: feePlanId || undefined });
    },
    invalidate: PAYMENT_KEYS,
    successMessage: charge ? 'Fee updated' : 'Fee added',
    onSuccess: onDone,
  });

  const choosePlan = (id: string) => {
    setFeePlanId(id);
    const plan = plans.find((p) => p.id === id);
    if (plan) {
      setDescription(plan.name);
      setAmount(String(plan.amount));
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      className="space-y-4"
    >
      {!charge && (
        <>
          <FormField label="Student" htmlFor="student" required>
            <StudentSelect value={studentId} onChange={setStudentId} />
          </FormField>
          {plans.length > 0 && (
            <FormField label="Fee plan" htmlFor="plan" hint="Optional – fills in the description and amount">
              <Select value={feePlanId || undefined} onValueChange={choosePlan}>
                <SelectTrigger id="plan">
                  <SelectValue placeholder="No plan (custom fee)" />
                </SelectTrigger>
                <SelectContent>
                  {plans.map((plan) => (
                    <SelectItem key={plan.id} value={plan.id}>
                      {plan.name} — {formatCurrency(plan.amount, currency)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          )}
        </>
      )}
      <FormField label="Description" htmlFor="description" required>
        <Input id="description" value={description} onChange={(e) => setDescription(e.target.value)} minLength={2} maxLength={150} required />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label={`Amount (${currency})`} htmlFor="charge-amount" required>
          <Input id="charge-amount" type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </FormField>
        <FormField label="Due date" htmlFor="dueDate" required>
          <Input id="dueDate" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
        </FormField>
        <FormField label="Period" htmlFor="period" hint="Optional month">
          <Input id="period" type="month" value={period} onChange={(e) => setPeriod(e.target.value)} />
        </FormField>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={(!charge && !studentId) || !Number(amount) || save.isPending}>
          {save.isPending ? 'Saving…' : charge ? 'Save changes' : 'Add fee'}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Bills a fee plan to every active student for a period. Safe to re-run: existing charges are skipped. */
export function GenerateChargesDialog({ open, onOpenChange }: DialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Generate fees</DialogTitle>
          <DialogDescription>Creates a fee for every active student. Students already billed for the period are skipped.</DialogDescription>
        </DialogHeader>
        <GenerateChargesForm onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function GenerateChargesForm({ onDone }: { onDone: () => void }) {
  const currency = useCurrency();
  const { data: plans = [], isLoading } = useQuery({ queryKey: queryKeys.feePlans, queryFn: () => api.get<FeePlan[]>('/payments/fee-plans') });
  const activePlans = plans.filter((p) => p.active);
  const [feePlanId, setFeePlanId] = useState('');
  const [period, setPeriod] = useState(currentPeriod());
  const [dueDate, setDueDate] = useState(`${currentPeriod()}-10`);
  const plan = activePlans.find((p) => p.id === feePlanId);

  const generate = useApiMutation({
    mutationFn: () => api.post<{ created: number; skipped: number }>('/payments/charges/generate', { feePlanId, period: period || undefined, dueDate }),
    invalidate: PAYMENT_KEYS,
    successMessage: (result) => `${result.created} created, ${result.skipped} skipped`,
    onSuccess: onDone,
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        generate.mutate();
      }}
      className="space-y-4"
    >
      <FormField label="Fee plan" htmlFor="gen-plan" required hint={!isLoading && activePlans.length === 0 ? 'Create an active fee plan first (Fee plans tab).' : undefined}>
        <Select value={feePlanId || undefined} onValueChange={setFeePlanId} disabled={activePlans.length === 0}>
          <SelectTrigger id="gen-plan">
            <SelectValue placeholder="Select a fee plan" />
          </SelectTrigger>
          <SelectContent>
            {activePlans.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name} — {formatCurrency(p.amount, currency)} ({humanise(p.frequency)})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Billing period" htmlFor="gen-period" required={plan?.frequency === 'monthly'}>
          <Input
            id="gen-period"
            type="month"
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
              if (e.target.value) setDueDate(`${e.target.value}-10`);
            }}
            required={plan?.frequency === 'monthly'}
          />
        </FormField>
        <FormField label="Due date" htmlFor="gen-due" required>
          <Input id="gen-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
        </FormField>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!feePlanId || generate.isPending}>
          {generate.isPending ? 'Generating…' : 'Generate fees'}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ─── Fee plans ─────────────────────────────────────────────────────────────

export function FeePlanDialog({ open, onOpenChange, plan }: DialogProps & { plan?: FeePlan | null }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{plan ? 'Edit fee plan' : 'New fee plan'}</DialogTitle>
          <DialogDescription>Fee plans define standard class fees you can bill to students.</DialogDescription>
        </DialogHeader>
        <FeePlanForm plan={plan ?? undefined} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function FeePlanForm({ plan, onDone }: { plan?: FeePlan; onDone: () => void }) {
  const currency = useCurrency();
  const [name, setName] = useState(plan?.name ?? '');
  const [amount, setAmount] = useState(plan ? String(plan.amount) : '');
  const [frequency, setFrequency] = useState<FeeFrequency>(plan?.frequency ?? 'monthly');
  const [description, setDescription] = useState(plan?.description ?? '');
  const [active, setActive] = useState(plan?.active ?? true);

  const save = useApiMutation({
    mutationFn: () => {
      const body = { name, amount: Number(amount), frequency, description: description || undefined, active };
      return plan ? api.patch<FeePlan>(`/payments/fee-plans/${plan.id}`, body) : api.post<FeePlan>('/payments/fee-plans', body);
    },
    invalidate: PAYMENT_KEYS,
    successMessage: plan ? 'Fee plan updated' : 'Fee plan created',
    onSuccess: onDone,
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      className="space-y-4"
    >
      <FormField label="Name" htmlFor="plan-name" required>
        <Input id="plan-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Monthly class fee" minLength={2} maxLength={100} required />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={`Amount (${currency})`} htmlFor="plan-amount" required>
          <Input id="plan-amount" type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </FormField>
        <FormField label="Frequency" htmlFor="plan-frequency" required>
          <Select value={frequency} onValueChange={(v) => setFrequency(v as FeeFrequency)}>
            <SelectTrigger id="plan-frequency">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FEE_FREQUENCIES.map((f) => (
                <SelectItem key={f} value={f}>
                  {humanise(f)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </div>
      <FormField label="Description" htmlFor="plan-description">
        <Textarea id="plan-description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
      </FormField>
      <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
        <span>
          <span className="block text-sm font-medium">Active</span>
          <span className="block text-xs text-muted-foreground">Inactive plans can't be billed and are hidden from students.</span>
        </span>
        <Switch checked={active} onCheckedChange={setActive} />
      </label>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!name || !Number(amount) || save.isPending}>
          {save.isPending ? 'Saving…' : plan ? 'Save changes' : 'Create plan'}
        </Button>
      </DialogFooter>
    </form>
  );
}
