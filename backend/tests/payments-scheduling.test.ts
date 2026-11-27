import { createTestContext, settle, type TestContext } from './helpers';

const isoDate = (offsetDays: number) => new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);

describe('Payments API', () => {
  let ctx: TestContext;
  let alice: { id: string };
  let bob: { id: string };
  let planId: string;

  beforeEach(async () => {
    ctx = await createTestContext();
    alice = await ctx.registerStudent({ fullName: 'Alice' });
    bob = await ctx.registerStudent({ fullName: 'Bob' });
    const plan = await ctx.teacher.post('/api/payments/fee-plans').send({ name: 'Monthly tuition', amount: 3000, frequency: 'monthly' }).expect(201);
    planId = plan.body.data.id;
  });
  afterEach(() => ctx.cleanup());

  const generate = (period: string, dueDate: string) =>
    ctx.teacher.post('/api/payments/charges/generate').send({ feePlanId: planId, period, dueDate }).expect(201);

  const chargeFor = async (studentId: string) => {
    const { body } = await ctx.teacher.get(`/api/payments/charges?studentId=${studentId}`).expect(200);
    return body.data[0];
  };

  it('generates monthly charges idempotently for active students', async () => {
    expect((await generate('2026-03', isoDate(10))).body.data).toEqual({ created: 2, skipped: 0 });
    expect((await generate('2026-03', isoDate(10))).body.data).toEqual({ created: 0, skipped: 2 });
    const charge = await chargeFor(alice.id);
    expect(charge).toMatchObject({ description: 'Monthly tuition – March 2026', amount: 3000, status: 'pending', balance: 3000 });
  });

  it('records partial and full payments and derives status', async () => {
    await generate('2026-03', isoDate(10));
    const charge = await chargeFor(alice.id);

    await ctx.teacher
      .post('/api/payments/records')
      .send({ studentId: alice.id, chargeId: charge.id, amount: 1000, paidOn: isoDate(0), method: 'cash' })
      .expect(201);
    expect((await chargeFor(alice.id)).status).toBe('partially-paid');

    const overpay = await ctx.teacher
      .post('/api/payments/records')
      .send({ studentId: alice.id, chargeId: charge.id, amount: 2500, paidOn: isoDate(0), method: 'cash' })
      .expect(400);
    expect(overpay.body.error.message).toMatch(/remaining balance of 2000.00/);

    await ctx.teacher
      .post('/api/payments/records')
      .send({ studentId: alice.id, chargeId: charge.id, amount: 2000, paidOn: isoDate(0), method: 'bank-transfer', reference: 'TX-1' })
      .expect(201);
    expect((await chargeFor(alice.id))).toMatchObject({ status: 'paid', balance: 0 });
  });

  it('rejects payments against another student’s charge', async () => {
    await generate('2026-03', isoDate(10));
    const bobsCharge = await chargeFor(bob.id);
    await ctx.teacher
      .post('/api/payments/records')
      .send({ studentId: alice.id, chargeId: bobsCharge.id, amount: 100, paidOn: isoDate(0), method: 'cash' })
      .expect(400);
  });

  it('marks unpaid charges past their due date as overdue and summarises finances', async () => {
    await generate('2026-02', isoDate(-5));
    const charge = await chargeFor(alice.id);
    await ctx.teacher.post('/api/payments/records').send({ studentId: alice.id, chargeId: charge.id, amount: 3000, paidOn: isoDate(0), method: 'cash' });

    const summary = await ctx.teacher.get('/api/payments/summary').expect(200);
    expect(summary.body.data).toMatchObject({ totalCollected: 3000, outstanding: 3000, overdue: 3000, currency: 'LKR' });
    expect(summary.body.data.statusCounts).toMatchObject({ paid: 1, overdue: 1 });
    expect(summary.body.data.studentsWithOutstanding).toEqual([expect.objectContaining({ fullName: 'Bob', outstanding: 3000 })]);
  });

  it('gives students a read-only statement of their own account', async () => {
    await generate('2026-03', isoDate(10));
    const agent = await ctx.studentAgent(alice.id);
    const { body } = await agent.get(`/api/payments/students/${alice.id}/account`).expect(200);
    expect(body.data.totals).toEqual({ totalCharged: 3000, totalPaid: 0, outstanding: 3000, overdue: 0 });
    expect(body.data.nextDue).toMatchObject({ amount: 3000 });

    await agent.get(`/api/payments/students/${bob.id}/account`).expect(403);
    await agent.get('/api/payments/summary').expect(403);
    await agent.post('/api/payments/records').send({}).expect(403);
  });

  it('sends due-soon and overdue reminders once per stage', async () => {
    await generate('2026-03', isoDate(1));
    const service = ctx.container.modules.payments.service;
    expect(await service.runReminders()).toBe(2);
    expect(await service.runReminders()).toBe(0);
    await settle(ctx);
    const agent = await ctx.studentAgent(alice.id);
    const notifications = await agent.get('/api/notifications').expect(200);
    expect(notifications.body.data[0]).toMatchObject({ type: 'payment', title: 'Payment due soon' });
  });

  it('protects charges that have payments from deletion', async () => {
    await generate('2026-03', isoDate(10));
    const charge = await chargeFor(alice.id);
    const payment = await ctx.teacher.post('/api/payments/records').send({ studentId: alice.id, chargeId: charge.id, amount: 500, paidOn: isoDate(0), method: 'cash' });
    await ctx.teacher.delete(`/api/payments/charges/${charge.id}`).expect(409);
    await ctx.teacher.delete(`/api/payments/records/${payment.body.data.id}`).expect(204);
    await ctx.teacher.delete(`/api/payments/charges/${charge.id}`).expect(204);
  });
});

describe('Scheduling API', () => {
  let ctx: TestContext;
  let alice: { id: string };

  beforeEach(async () => {
    ctx = await createTestContext();
    alice = await ctx.registerStudent({ fullName: 'Alice' });
  });
  afterEach(() => ctx.cleanup());

  const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 3600000).toISOString();

  it('creates weekly series and lists upcoming classes', async () => {
    const created = await ctx.teacher
      .post('/api/scheduling/classes')
      .send({ title: 'Physics', startsAt: hoursFromNow(48), endsAt: hoursFromNow(50), repeatWeeks: 3 })
      .expect(201);
    expect(created.body.data).toHaveLength(4);
    expect(new Set(created.body.data.map((c: { seriesId: string }) => c.seriesId)).size).toBe(1);

    const agent = await ctx.studentAgent(alice.id);
    const upcoming = await agent.get('/api/scheduling/classes/upcoming').expect(200);
    expect(upcoming.body.data).toHaveLength(4);
    await agent.post('/api/scheduling/classes').send({ title: 'x', startsAt: hoursFromNow(1), endsAt: hoursFromNow(2) }).expect(403);
  });

  it('clears optional class details on edit', async () => {
    const created = await ctx.teacher
      .post('/api/scheduling/classes')
      .send({ title: 'Maths', topic: 'Vectors', location: 'Hall A', startsAt: hoursFromNow(30), endsAt: hoursFromNow(32) })
      .expect(201);
    const { body } = await ctx.teacher.patch(`/api/scheduling/classes/${created.body.data[0].id}`).send({ topic: '', meetingUrl: '' }).expect(200);
    expect(body.data).not.toHaveProperty('topic');
    expect(body.data.location).toBe('Hall A');
  });

  it('validates that a class ends after it starts', async () => {
    await ctx.teacher.post('/api/scheduling/classes').send({ title: 'Bad', startsAt: hoursFromNow(5), endsAt: hoursFromNow(4) }).expect(400);
  });

  it('notifies students about schedule changes and cancellations', async () => {
    const created = await ctx.teacher
      .post('/api/scheduling/classes')
      .send({ title: 'Chemistry', startsAt: hoursFromNow(72), endsAt: hoursFromNow(74) })
      .expect(201);
    const id = created.body.data[0].id;

    await ctx.teacher.patch(`/api/scheduling/classes/${id}`).send({ startsAt: hoursFromNow(96), endsAt: hoursFromNow(98) }).expect(200);
    await ctx.teacher.post(`/api/scheduling/classes/${id}/cancel`).send({ reason: 'Public holiday' }).expect(200);
    await settle(ctx);

    const agent = await ctx.studentAgent(alice.id);
    const titles = (await agent.get('/api/notifications').expect(200)).body.data.map((n: { title: string }) => n.title);
    expect(titles).toEqual(expect.arrayContaining(['New class scheduled', 'Class schedule changed', 'Class cancelled']));

    const list = await agent.get('/api/scheduling/classes?status=cancelled').expect(200);
    expect(list.body.data[0]).toMatchObject({ id, cancellationReason: 'Public holiday', displayStatus: 'cancelled' });
  });

  it('sends one upcoming-class reminder within 24 hours of the start', async () => {
    await ctx.teacher.post('/api/scheduling/classes').send({ title: 'Soon', startsAt: hoursFromNow(3), endsAt: hoursFromNow(5) }).expect(201);
    await ctx.teacher.post('/api/scheduling/classes').send({ title: 'Later', startsAt: hoursFromNow(48), endsAt: hoursFromNow(50) }).expect(201);
    const service = ctx.container.modules.scheduling.service;
    expect(await service.runUpcomingReminders()).toBe(1);
    expect(await service.runUpcomingReminders()).toBe(0);
  });

  it('publishes announcements to students', async () => {
    await ctx.teacher.post('/api/scheduling/announcements').send({ title: 'Exam timetable', body: 'See attached', pinned: true }).expect(201);
    await settle(ctx);
    const agent = await ctx.studentAgent(alice.id);
    const list = await agent.get('/api/scheduling/announcements').expect(200);
    expect(list.body.data[0]).toMatchObject({ title: 'Exam timetable', pinned: true });
  });
});
