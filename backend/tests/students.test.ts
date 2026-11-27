import { createTestContext, settle, type TestContext } from './helpers';

describe('Student management', () => {
  let ctx: TestContext;
  beforeEach(async () => (ctx = await createTestContext()));
  afterEach(() => ctx.cleanup());

  it('registers students with sequential unique IDs and a one-time temporary password', async () => {
    const first = await ctx.registerStudent({ fullName: 'Amara Perera' });
    const second = await ctx.registerStudent({ fullName: 'Nimal Silva' });
    expect(first.studentCode).toBe('STU-0001');
    expect(second.studentCode).toBe('STU-0002');
    expect(first.temporaryPassword).toHaveLength(12);

    const profile = await ctx.teacher.get(`/api/students/${first.id}`).expect(200);
    expect(JSON.stringify(profile.body)).not.toContain('passwordHash');
  });

  it('assigns unique codes even when registrations happen concurrently', async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => ctx.registerStudent()));
    expect(new Set(results.map((r) => r.studentCode)).size).toBe(5);
  });

  it('rejects duplicate emails', async () => {
    await ctx.registerStudent({ email: 'dup@example.com' });
    const response = await ctx.teacher.post('/api/students').send({ fullName: 'Copy Cat', email: 'DUP@example.com' }).expect(409);
    expect(response.body.error.code).toBe('CONFLICT');
  });

  it('validates input and reports field-level errors', async () => {
    const response = await ctx.teacher.post('/api/students').send({ fullName: 'A', email: 'not-an-email' }).expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.map((d: { path: string }) => d.path)).toEqual(expect.arrayContaining(['fullName', 'email']));
  });

  it('searches and filters by status with pagination metadata', async () => {
    await ctx.registerStudent({ fullName: 'Kasun Fernando' });
    const other = await ctx.registerStudent({ fullName: 'Dilani Jayasuriya' });
    await ctx.teacher.patch(`/api/students/${other.id}/status`).send({ status: 'inactive' }).expect(200);

    const search = await ctx.teacher.get('/api/students?search=kasun').expect(200);
    expect(search.body.data).toHaveLength(1);
    expect(search.body.meta).toMatchObject({ page: 1, total: 1 });

    const inactive = await ctx.teacher.get('/api/students?status=inactive').expect(200);
    expect(inactive.body.data.map((s: { id: string }) => s.id)).toEqual([other.id]);
  });

  it('updates student details', async () => {
    const student = await ctx.registerStudent();
    const response = await ctx.teacher.patch(`/api/students/${student.id}`).send({ phone: '+94 77 123 4567', grade: 'Grade 11' }).expect(200);
    expect(response.body.data).toMatchObject({ phone: '+94 77 123 4567', grade: 'Grade 11' });
  });

  it('clears optional fields when an edit sends them empty, and keeps omitted ones', async () => {
    const student = await ctx.registerStudent({ phone: '+94 77 111 2222', grade: 'Grade 10', school: 'Royal College' });
    const { body } = await ctx.teacher.patch(`/api/students/${student.id}`).send({ phone: '', grade: '' }).expect(200);
    expect(body.data).not.toHaveProperty('phone');
    expect(body.data).not.toHaveProperty('grade');
    expect(body.data.school).toBe('Royal College');
  });

  it('notifies the teacher about new registrations', async () => {
    await ctx.registerStudent({ fullName: 'Ruwan Bandara' });
    await settle(ctx);
    const notifications = await ctx.teacher.get('/api/notifications').expect(200);
    expect(notifications.body.data[0]).toMatchObject({ type: 'student', body: expect.stringContaining('Ruwan Bandara') });
  });

  it('lets a student see only their own profile', async () => {
    const me = await ctx.registerStudent();
    const other = await ctx.registerStudent();
    const agent = await ctx.studentAgent(me.id);

    await agent.get('/api/students/me').expect(200);
    await agent.get(`/api/students/${me.id}`).expect(200);
    await agent.get(`/api/students/${other.id}`).expect(403);
    await agent.get('/api/students').expect(403);
    await agent.patch(`/api/students/${me.id}`).send({ fullName: 'Hacker' }).expect(403);
  });

  it('accepts image avatars and rejects other file types', async () => {
    const student = await ctx.registerStudent();
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    await ctx.teacher.post(`/api/students/${student.id}/avatar`).attach('file', png, { filename: 'me.png', contentType: 'image/png' }).expect(200);
    const avatar = await ctx.teacher.get(`/api/students/${student.id}/avatar`).expect(200);
    expect(avatar.headers['content-type']).toBe('image/png');

    await ctx.teacher
      .post(`/api/students/${student.id}/avatar`)
      .attach('file', Buffer.from('<script>'), { filename: 'evil.html', contentType: 'text/html' })
      .expect(400);
  });

  it('resets a password and returns a new temporary password', async () => {
    const student = await ctx.registerStudent();
    const response = await ctx.teacher.post(`/api/students/${student.id}/reset-password`).send({}).expect(200);
    expect(response.body.data.temporaryPassword).toHaveLength(12);
    expect(response.body.data.temporaryPassword).not.toBe(student.temporaryPassword);
  });
});
