import { badRequest, conflict, notFound } from '../../common/errors';
import type { EventBus } from '../../common/events';
import { inDateRange, newId, nowIso, round2, sortByAsc, sortByDesc, sumBy, toDateKey } from '../../common/utils';
import type { Repository } from '../../storage/storage.types';
import type { SettingsService } from '../settings/settings.service';
import type { StudentDirectory } from '../students/students.types';
import { accountTotals, collectedByMonth, withBalances } from './payments.calculations';
import type {
  ChargeQuery,
  CreateChargeInput,
  FeePlanInput,
  GenerateChargesInput,
  PaymentQuery,
  RecordPaymentInput,
  UpdateChargeInput,
  UpdatePaymentInput,
} from './payments.schemas';
import type { Charge, ChargeWithBalance, FeePlan, Payment } from './payments.types';

const DAY_MS = 86400000;

/**
 * Fee plans, charges (amounts owed) and manually recorded payments.
 * No payment gateway: the teacher records money received.
 */
export class PaymentService {
  constructor(
    private readonly feePlans: Repository<FeePlan>,
    private readonly charges: Repository<Charge>,
    private readonly payments: Repository<Payment>,
    private readonly students: StudentDirectory,
    private readonly settings: SettingsService,
    private readonly events: EventBus,
    private readonly today: () => string = () => toDateKey(new Date()),
  ) {}

  // ------------------------------------------------------------------ fee plans

  async listFeePlans(activeOnly = false): Promise<FeePlan[]> {
    const plans = await this.feePlans.findMany((p) => !activeOnly || p.active);
    return sortByAsc(plans, (p) => p.name);
  }

  async createFeePlan(input: FeePlanInput): Promise<FeePlan> {
    const now = nowIso();
    return this.feePlans.insert({ ...input, id: newId(), createdAt: now, updatedAt: now });
  }

  async updateFeePlan(id: string, input: Partial<FeePlanInput>): Promise<FeePlan> {
    if (!(await this.feePlans.findById(id))) throw notFound('Fee plan');
    return this.feePlans.update(id, { ...input, updatedAt: nowIso() });
  }

  async deleteFeePlan(id: string): Promise<void> {
    if (await this.charges.findOne((c) => c.feePlanId === id)) {
      throw conflict('This fee plan has charges. Deactivate it instead of deleting.');
    }
    if (!(await this.feePlans.delete(id))) throw notFound('Fee plan');
  }

  // ------------------------------------------------------------------ charges

  async listCharges(query: ChargeQuery = {}) {
    const [charges, payments, names] = await Promise.all([
      this.charges.findMany(
        (c) =>
          (!query.studentId || c.studentId === query.studentId) &&
          (!query.period || c.period === query.period) &&
          inDateRange(c.dueDate, query.from, query.to),
      ),
      this.payments.findAll(),
      this.students.nameMap(),
    ]);
    return sortByDesc(withBalances(charges, payments, this.today()), (c) => c.dueDate)
      .filter((c) => !query.status || c.status === query.status)
      .map((c) => ({ ...c, studentName: names.get(c.studentId) ?? 'Unknown student' }));
  }

  async createCharge(input: CreateChargeInput): Promise<Charge> {
    await this.students.getById(input.studentId);
    if (input.feePlanId && !(await this.feePlans.findById(input.feePlanId))) throw notFound('Fee plan');
    const now = nowIso();
    return this.charges.insert({ ...input, id: newId(), createdAt: now, updatedAt: now });
  }

  /**
   * Bills a fee plan to many students at once. Students who already have a
   * charge for the same plan and period are skipped, so it is safe to re-run.
   */
  async generateCharges(input: GenerateChargesInput): Promise<{ created: number; skipped: number }> {
    const plan = await this.feePlans.findById(input.feePlanId);
    if (!plan) throw notFound('Fee plan');
    if (plan.frequency === 'monthly' && !input.period) throw badRequest('A billing period (YYYY-MM) is required for monthly fees');

    const active = await this.students.listActive();
    const targets = input.studentIds ? active.filter((s) => input.studentIds!.includes(s.id)) : active;
    const existing = await this.charges.findMany((c) => c.feePlanId === plan.id && c.period === input.period);
    const alreadyBilled = new Set(existing.map((c) => c.studentId));

    const now = nowIso();
    const description = input.period ? `${plan.name} – ${formatPeriod(input.period)}` : plan.name;
    const newCharges: Charge[] = targets
      .filter((student) => !alreadyBilled.has(student.id))
      .map((student) => ({
        id: newId(),
        studentId: student.id,
        feePlanId: plan.id,
        description,
        period: input.period,
        amount: plan.amount,
        dueDate: input.dueDate,
        createdAt: now,
        updatedAt: now,
      }));
    await this.charges.insertMany(newCharges);
    return { created: newCharges.length, skipped: targets.length - newCharges.length };
  }

  async updateCharge(id: string, input: UpdateChargeInput): Promise<Charge> {
    const charge = await this.charges.findById(id);
    if (!charge) throw notFound('Charge');
    if (input.amount !== undefined) {
      const paid = sumBy(await this.payments.findMany((p) => p.chargeId === id), (p) => p.amount);
      if (input.amount < paid) throw badRequest(`Amount cannot be less than what has already been paid (${paid})`);
    }
    const dueDateMoved = input.dueDate && input.dueDate !== charge.dueDate;
    return this.charges.update(id, { ...input, ...(dueDateMoved ? { reminderStage: undefined } : {}), updatedAt: nowIso() });
  }

  async deleteCharge(id: string): Promise<void> {
    if (await this.payments.findOne((p) => p.chargeId === id)) {
      throw conflict('Payments are recorded against this charge. Delete those payments first.');
    }
    if (!(await this.charges.delete(id))) throw notFound('Charge');
  }

  // ------------------------------------------------------------------ payments

  async listPayments(query: PaymentQuery = {}) {
    const [payments, charges, names] = await Promise.all([
      this.payments.findMany(
        (p) =>
          (!query.studentId || p.studentId === query.studentId) &&
          (!query.method || p.method === query.method) &&
          inDateRange(p.paidOn, query.from, query.to),
      ),
      this.charges.findAll(),
      this.students.nameMap(),
    ]);
    const descriptions = new Map(charges.map((c) => [c.id, c.description]));
    return sortByDesc(payments, (p) => `${p.paidOn}${p.createdAt}`).map((p) => ({
      ...p,
      studentName: names.get(p.studentId) ?? 'Unknown student',
      chargeDescription: descriptions.get(p.chargeId) ?? '',
    }));
  }

  async recordPayment(input: RecordPaymentInput): Promise<Payment> {
    const charge = await this.charges.findById(input.chargeId);
    if (!charge || charge.studentId !== input.studentId) throw badRequest('The charge does not belong to this student');
    await this.assertWithinBalance(charge, input.amount);

    const now = nowIso();
    const payment = await this.payments.insert({ ...input, id: newId(), createdAt: now, updatedAt: now });
    this.events.emit('payment.recorded', { paymentId: payment.id, studentId: payment.studentId, amount: payment.amount });
    return payment;
  }

  async updatePayment(id: string, input: UpdatePaymentInput): Promise<Payment> {
    const payment = await this.payments.findById(id);
    if (!payment) throw notFound('Payment');
    if (input.amount !== undefined) {
      const charge = await this.charges.findById(payment.chargeId);
      if (charge) await this.assertWithinBalance(charge, input.amount, payment.id);
    }
    return this.payments.update(id, { ...input, updatedAt: nowIso() });
  }

  async deletePayment(id: string): Promise<void> {
    if (!(await this.payments.delete(id))) throw notFound('Payment');
  }

  // ------------------------------------------------------------------ views

  /** A student's statement: charges with status, payments and totals. */
  async studentAccount(studentId: string) {
    const student = await this.students.getById(studentId);
    const [charges, payments] = await Promise.all([
      this.charges.findMany((c) => c.studentId === studentId),
      this.payments.findMany((p) => p.studentId === studentId),
    ]);
    const detailed = withBalances(charges, payments, this.today());
    const descriptions = new Map(charges.map((c) => [c.id, c.description]));
    const nextDue = sortByAsc(detailed.filter((c) => c.balance > 0 && c.status !== 'overdue'), (c) => c.dueDate)[0] ?? null;
    return {
      student: { id: student.id, fullName: student.fullName, studentCode: student.studentCode },
      totals: accountTotals(detailed),
      nextDue,
      charges: sortByDesc(detailed, (c) => c.dueDate),
      payments: sortByDesc(payments, (p) => p.paidOn).map((p) => ({ ...p, chargeDescription: descriptions.get(p.chargeId) ?? '' })),
      feePlans: await this.listFeePlans(true),
    };
  }

  /** Financial overview for the teacher dashboard and payments page. */
  async summary(range: { from?: string; to?: string } = {}) {
    const today = this.today();
    const [charges, payments, students] = await Promise.all([this.charges.findAll(), this.payments.findAll(), this.students.listAll()]);
    const detailed = withBalances(charges, payments, today);
    const paymentsInRange = payments.filter((p) => inDateRange(p.paidOn, range.from, range.to));
    const names = new Map(students.map((s) => [s.id, s]));

    const byStudent = new Map<string, ChargeWithBalance[]>();
    for (const charge of detailed.filter((c) => c.balance > 0)) {
      byStudent.set(charge.studentId, [...(byStudent.get(charge.studentId) ?? []), charge]);
    }
    const studentsWithOutstanding = [...byStudent.entries()]
      .map(([studentId, owed]) => ({
        studentId,
        fullName: names.get(studentId)?.fullName ?? 'Unknown student',
        studentCode: names.get(studentId)?.studentCode ?? '',
        outstanding: sumBy(owed, (c) => c.balance),
        overdue: sumBy(owed.filter((c) => c.status === 'overdue'), (c) => c.balance),
        charges: owed.length,
      }))
      .sort((a, b) => b.outstanding - a.outstanding);

    const methods = [...new Set(paymentsInRange.map((p) => p.method))];
    const thisMonth = today.slice(0, 7);

    return {
      totalCollected: sumBy(paymentsInRange, (p) => p.amount),
      collectedThisMonth: sumBy(payments.filter((p) => p.paidOn.startsWith(thisMonth)), (p) => p.amount),
      ...pick(accountTotals(detailed), ['outstanding', 'overdue', 'totalCharged']),
      statusCounts: {
        paid: detailed.filter((c) => c.status === 'paid').length,
        'partially-paid': detailed.filter((c) => c.status === 'partially-paid').length,
        pending: detailed.filter((c) => c.status === 'pending').length,
        overdue: detailed.filter((c) => c.status === 'overdue').length,
      },
      collectedByMonth: collectedByMonth(payments, today),
      byMethod: methods.map((method) => ({ method, amount: sumBy(paymentsInRange.filter((p) => p.method === method), (p) => p.amount) })),
      studentsWithOutstanding,
      currency: (await this.settings.get()).currency,
    };
  }

  // ------------------------------------------------------------------ jobs

  /** Sends "due soon" and "overdue" reminders once per stage for each unpaid charge. */
  async runReminders(): Promise<number> {
    const today = this.today();
    const { paymentReminderDays } = await this.settings.get();
    const soonLimit = toDateKey(new Date(new Date(`${today}T00:00:00Z`).getTime() + paymentReminderDays * DAY_MS));
    const [charges, payments] = await Promise.all([this.charges.findAll(), this.payments.findAll()]);

    const stages = new Map<string, 'due-soon' | 'overdue'>();
    for (const charge of withBalances(charges, payments, today)) {
      if (charge.balance <= 0) continue;
      const stage = charge.status === 'overdue' ? 'overdue' : charge.dueDate <= soonLimit ? 'due-soon' : null;
      if (!stage || charge.reminderStage === stage) continue;
      stages.set(charge.id, stage);
      this.events.emit('payment.reminder', {
        chargeId: charge.id,
        studentId: charge.studentId,
        description: charge.description,
        balance: charge.balance,
        dueDate: charge.dueDate,
        overdue: stage === 'overdue',
      });
    }
    if (stages.size) {
      await this.charges.updateMany((c) => stages.has(c.id), (c) => ({ ...c, reminderStage: stages.get(c.id) }));
    }
    return stages.size;
  }

  private async assertWithinBalance(charge: Charge, amount: number, excludePaymentId?: string): Promise<void> {
    const others = await this.payments.findMany((p) => p.chargeId === charge.id && p.id !== excludePaymentId);
    const remaining = round2(charge.amount - sumBy(others, (p) => p.amount));
    if (amount > remaining) throw badRequest(`Payment exceeds the remaining balance of ${remaining.toFixed(2)}`);
  }
}

function formatPeriod(period: string): string {
  const [year, month] = period.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function pick<T extends object, K extends keyof T>(value: T, keys: K[]): Pick<T, K> {
  return Object.fromEntries(keys.map((key) => [key, value[key]])) as Pick<T, K>;
}
