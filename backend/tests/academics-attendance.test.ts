import { createTestContext, settle, type TestContext } from './helpers';

describe('Academics API', () => {
  let ctx: TestContext;
  let alice: { id: string };
  let bob: { id: string };
  let examId: string;

  beforeEach(async () => {
    ctx = await createTestContext();
    alice = await ctx.registerStudent({ fullName: 'Alice' });
    bob = await ctx.registerStudent({ fullName: 'Bob' });
    const exam = await ctx.teacher
      .post('/api/academics/exams')
      .send({ title: 'Term Test 1', subject: 'Mathematics', examDate: '2026-03-01', maxMarks: 50 })
      .expect(201);
    examId = exam.body.data.id;
  });
  afterEach(() => ctx.cleanup());

  it('saves marks, ranks students and computes statistics', async () => {
    await ctx.teacher
      .put(`/api/academics/exams/${examId}/marks`)
      .send({ entries: [{ studentId: alice.id, score: 45 }, { studentId: bob.id, score: 30, remarks: 'Revise algebra' }] })
      .expect(200);

    const { body } = await ctx.teacher.get(`/api/academics/exams/${examId}`).expect(200);
    expect(body.data.statistics).toMatchObject({ attempted: 2, average: 37.5, highest: 45, lowest: 30, averagePercentage: 75 });
    const rows = Object.fromEntries(body.data.results.map((r: { fullName: string }) => [r.fullName, r]));
    expect(rows.Alice).toMatchObject({ rank: 1, percentage: 90, grade: 'A' });
    expect(rows.Bob).toMatchObject({ rank: 2, percentage: 60, grade: 'C', remarks: 'Revise algebra' });
  });

  it('rejects scores above the maximum and unknown students', async () => {
    await ctx.teacher.put(`/api/academics/exams/${examId}/marks`).send({ entries: [{ studentId: alice.id, score: 51 }] }).expect(400);
    await ctx.teacher.put(`/api/academics/exams/${examId}/marks`).send({ entries: [{ studentId: 'nobody', score: 10 }] }).expect(400);
  });

  it('notifies students when their result is published', async () => {
    await ctx.teacher.put(`/api/academics/exams/${examId}/marks`).send({ entries: [{ studentId: alice.id, score: 40 }] }).expect(200);
    await settle(ctx);
    const agent = await ctx.studentAgent(alice.id);
    const notifications = await agent.get('/api/notifications').expect(200);
    expect(notifications.body.data[0]).toMatchObject({ type: 'exam', link: '/student/performance' });
  });

  it('shows students only their own results plus anonymous class statistics', async () => {
    await ctx.teacher
      .put(`/api/academics/exams/${examId}/marks`)
      .send({ entries: [{ studentId: alice.id, score: 45 }, { studentId: bob.id, score: 30 }] })
      .expect(200);
    const agent = await ctx.studentAgent(alice.id);

    const exams = await agent.get('/api/academics/exams').expect(200);
    expect(exams.body.data[0]).toMatchObject({ score: 45, percentage: 90 });

    const detail = await agent.get(`/api/academics/exams/${examId}`).expect(200);
    expect(detail.body.data.result).toMatchObject({ score: 45, rank: 1 });
    expect(detail.body.data).not.toHaveProperty('results');
    expect(JSON.stringify(detail.body)).not.toContain('Bob');

    await agent.get(`/api/academics/students/${bob.id}/performance`).expect(403);
    const own = await agent.get(`/api/academics/students/${alice.id}/performance`).expect(200);
    expect(own.body.data).toMatchObject({ overallAverage: 90, overallRank: 1, rankedStudents: 2 });
    await agent.get('/api/academics/overview').expect(403);
    await agent.post('/api/academics/exams').send({ title: 'x', subject: 'y', examDate: '2026-01-01', maxMarks: 10 }).expect(403);
  });

  it('builds the class overview with comparisons and rankings', async () => {
    const second = await ctx.teacher.post('/api/academics/exams').send({ title: 'Term Test 2', subject: 'Science', examDate: '2026-04-01', maxMarks: 100 });
    await ctx.teacher.put(`/api/academics/exams/${examId}/marks`).send({ entries: [{ studentId: alice.id, score: 40 }, { studentId: bob.id, score: 10 }] });
    await ctx.teacher.put(`/api/academics/exams/${second.body.data.id}/marks`).send({ entries: [{ studentId: alice.id, score: 70 }, { studentId: bob.id, score: 30 }] });

    const { body } = await ctx.teacher.get('/api/academics/overview').expect(200);
    expect(body.data.examComparison.map((e: { title: string }) => e.title)).toEqual(['Term Test 1', 'Term Test 2']);
    expect(body.data.subjects).toHaveLength(2);
    expect(body.data.topPerformers[0]).toMatchObject({ fullName: 'Alice', rank: 1, average: 75 });
    expect(body.data.needsAttention.map((s: { fullName: string }) => s.fullName)).toEqual(['Bob']);
  });

  it('prevents lowering max marks below an existing score and deletes marks with the exam', async () => {
    await ctx.teacher.put(`/api/academics/exams/${examId}/marks`).send({ entries: [{ studentId: alice.id, score: 45 }] });
    await ctx.teacher.patch(`/api/academics/exams/${examId}`).send({ maxMarks: 40 }).expect(400);
    await ctx.teacher.delete(`/api/academics/exams/${examId}`).expect(204);
    await ctx.teacher.get(`/api/academics/exams/${examId}`).expect(404);
  });
});

describe('Attendance API', () => {
  let ctx: TestContext;
  let alice: { id: string };
  let bob: { id: string };

  beforeEach(async () => {
    ctx = await createTestContext();
    alice = await ctx.registerStudent({ fullName: 'Alice' });
    bob = await ctx.registerStudent({ fullName: 'Bob' });
  });
  afterEach(() => ctx.cleanup());

  const createSession = (date: string, aliceStatus: string, bobStatus: string) =>
    ctx.teacher
      .post('/api/attendance/sessions')
      .send({
        date,
        title: `Class ${date}`,
        records: [
          { studentId: alice.id, status: aliceStatus },
          { studentId: bob.id, status: bobStatus },
        ],
      })
      .expect(201);

  it('creates sessions, updates records and summarises attendance', async () => {
    const session = await createSession('2026-03-02', 'present', 'absent');
    await createSession('2026-03-09', 'late', 'absent');
    await createSession('2026-04-06', 'present', 'present');

    await ctx.teacher
      .put(`/api/attendance/sessions/${session.body.data.id}/records`)
      .send({ records: [{ studentId: bob.id, status: 'late', note: 'Bus delay' }] })
      .expect(200);

    const { body } = await ctx.teacher.get('/api/attendance/summary').expect(200);
    expect(body.data.totalSessions).toBe(3);
    const rates = Object.fromEntries(body.data.students.map((s: { fullName: string }) => [s.fullName, s]));
    expect(rates.Alice).toMatchObject({ attendanceRate: 100, late: 1 });
    expect(rates.Bob).toMatchObject({ attendanceRate: 66.7, absent: 1 });
    expect(body.data.lowAttendance.map((s: { fullName: string }) => s.fullName)).toEqual(['Bob']);

    const march = await ctx.teacher.get('/api/attendance/summary?from=2026-03-01&to=2026-03-31').expect(200);
    expect(march.body.data.totalSessions).toBe(2);
  });

  it('shows a student their own history only', async () => {
    await createSession('2026-03-02', 'present', 'absent');
    await createSession('2026-04-06', 'absent', 'present');
    const agent = await ctx.studentAgent(alice.id);

    const { body } = await agent.get(`/api/attendance/students/${alice.id}`).expect(200);
    expect(body.data.summary).toMatchObject({ total: 2, present: 1, absent: 1, attendanceRate: 50, belowThreshold: true });
    expect(body.data.monthly.map((m: { month: string }) => m.month)).toEqual(['2026-03', '2026-04']);

    await agent.get(`/api/attendance/students/${bob.id}`).expect(403);
    await agent.get('/api/attendance/sessions').expect(403);
    await agent.post('/api/attendance/sessions').send({ date: '2026-01-01', title: 'x' }).expect(403);
  });

  it('rejects records for unknown students', async () => {
    await ctx.teacher
      .post('/api/attendance/sessions')
      .send({ date: '2026-03-02', title: 'X', records: [{ studentId: 'ghost', status: 'present' }] })
      .expect(400);
  });
});
