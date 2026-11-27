import { createTestContext, type TestContext } from './helpers';

/** Every teacher-only endpoint must refuse a signed-in student with 403. */
const TEACHER_ONLY: Array<[method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string]> = [
  ['get', '/api/students'],
  ['post', '/api/students'],
  ['get', '/api/students/options'],
  ['patch', '/api/students/:other/status'],
  ['post', '/api/students/:other/reset-password'],
  ['post', '/api/academics/exams'],
  ['get', '/api/academics/overview'],
  ['get', '/api/attendance/sessions'],
  ['get', '/api/attendance/summary'],
  ['post', '/api/resources'],
  ['post', '/api/assignments'],
  ['post', '/api/scheduling/classes'],
  ['post', '/api/scheduling/announcements'],
  ['get', '/api/payments/summary'],
  ['get', '/api/payments/charges'],
  ['post', '/api/payments/records'],
  ['post', '/api/payments/fee-plans'],
  ['put', '/api/settings'],
  ['get', '/api/system/storage'],
  ['post', '/api/system/backups'],
  ['get', '/api/dashboard/teacher'],
];

describe('Role-based access control', () => {
  let ctx: TestContext;
  let studentId: string;
  let otherId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    studentId = (await ctx.registerStudent()).id;
    otherId = (await ctx.registerStudent()).id;
  });
  afterAll(() => ctx.cleanup());

  it.each(TEACHER_ONLY)('student cannot %s %s', async (method, path) => {
    const agent = await ctx.studentAgent(studentId);
    const response = await agent[method](path.replace(':other', otherId)).send({});
    expect(response.status).toBe(403);
  });

  it('the teacher cannot use the student dashboard endpoint', async () => {
    await ctx.teacher.get('/api/dashboard/student').expect(403);
  });

  it('returns 404 with the standard shape for unknown API routes', async () => {
    const response = await ctx.teacher.get('/api/does-not-exist').expect(404);
    expect(response.body.success).toBe(false);
  });
});

describe('Dashboards, settings and backups', () => {
  let ctx: TestContext;
  beforeEach(async () => (ctx = await createTestContext()));
  afterEach(() => ctx.cleanup());

  it('aggregates the teacher dashboard', async () => {
    const student = await ctx.registerStudent();
    await ctx.teacher.post('/api/attendance/sessions').send({ date: '2026-03-02', title: 'W1', records: [{ studentId: student.id, status: 'present' }] });
    const { body } = await ctx.teacher.get('/api/dashboard/teacher').expect(200);
    expect(body.data.stats).toMatchObject({ totalStudents: 1, attendanceRate: 100, outstanding: 0, pendingEvaluation: 0 });
    expect(body.data).toHaveProperty('academicOverview.distribution');
    expect(body.data.recentActivity[0].type).toBe('student');
  });

  it('aggregates the student dashboard', async () => {
    const student = await ctx.registerStudent();
    const agent = await ctx.studentAgent(student.id);
    const { body } = await agent.get('/api/dashboard/student').expect(200);
    expect(body.data).toMatchObject({ pendingAssignmentCount: 0, payments: { outstanding: 0 }, attendance: { total: 0 } });
  });

  it('lets the teacher update class settings that everyone can read', async () => {
    await ctx.teacher.put('/api/settings').send({ className: 'Physics with Mr. Perera', currency: 'usd' }).expect(200);
    const student = await ctx.registerStudent();
    const agent = await ctx.studentAgent(student.id);
    const { body } = await agent.get('/api/settings').expect(200);
    expect(body.data).toMatchObject({ className: 'Physics with Mr. Perera', currency: 'USD', passMark: 40 });
  });

  it('creates and restores backups through the API', async () => {
    const student = await ctx.registerStudent({ fullName: 'Before Backup' });
    const backup = await ctx.teacher.post('/api/system/backups').expect(201);
    await ctx.teacher.patch(`/api/students/${student.id}`).send({ fullName: 'After Backup' }).expect(200);

    await ctx.teacher.post(`/api/system/backups/${backup.body.data.id}/restore`).expect(200);
    const restored = await ctx.teacher.get(`/api/students/${student.id}`).expect(200);
    expect(restored.body.data.fullName).toBe('Before Backup');

    const status = await ctx.teacher.get('/api/system/storage').expect(200);
    expect(status.body.data).toMatchObject({ driver: 'local', connected: true });
  });
});
