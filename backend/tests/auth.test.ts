import os from 'node:os';
import request from 'supertest';
import { createApp } from '../src/app';
import { silentLogger } from '../src/common/logger';
import { loadConfig } from '../src/config/env';
import { createContainer } from '../src/container';
import { createTestContext, TEACHER_EMAIL, type TestContext } from './helpers';

describe('Authentication & sessions', () => {
  let ctx: TestContext;
  beforeEach(async () => (ctx = await createTestContext()));
  afterEach(() => ctx.cleanup());

  it('rejects unauthenticated requests with 401 and the standard error shape', async () => {
    const response = await request(ctx.app).get('/api/students').expect(401);
    expect(response.body).toEqual({ success: false, error: { code: 'UNAUTHORIZED', message: expect.any(String) } });
  });

  it('exposes the available login options publicly', async () => {
    const response = await request(ctx.app).get('/api/auth/options').expect(200);
    expect(response.body.data).toMatchObject({ passwordEnabled: true, devLoginEnabled: true, googleEnabled: false });
  });

  it('signs the teacher in with an httpOnly session cookie', async () => {
    const response = await request(ctx.app).post('/api/auth/dev-login').send({ role: 'teacher' }).expect(200);
    const cookie = String(response.headers['set-cookie']);
    expect(cookie).toContain('tms_session=');
    expect(cookie).toContain('HttpOnly');
    expect(response.body.data).toMatchObject({ role: 'teacher', email: TEACHER_EMAIL });
  });

  it('returns the current user from /auth/me', async () => {
    const response = await ctx.teacher.get('/api/auth/me').expect(200);
    expect(response.body.data.role).toBe('teacher');
  });

  it('lets a student sign in with email or student code and the temporary password', async () => {
    const student = await ctx.registerStudent();

    const byEmail = await request(ctx.app)
      .post('/api/auth/login')
      .send({ identifier: student.email, password: student.temporaryPassword })
      .expect(200);
    expect(byEmail.body.data).toMatchObject({ role: 'student', userId: student.id });

    await request(ctx.app)
      .post('/api/auth/login')
      .send({ identifier: student.studentCode.toLowerCase(), password: student.temporaryPassword })
      .expect(200);
  });

  it('rejects wrong passwords and unknown users with the same generic message', async () => {
    const student = await ctx.registerStudent();
    const wrong = await request(ctx.app).post('/api/auth/login').send({ identifier: student.email, password: 'nope-nope' }).expect(401);
    const unknown = await request(ctx.app).post('/api/auth/login').send({ identifier: 'ghost@example.com', password: 'whatever1' }).expect(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });

  it('blocks deactivated students immediately, including existing sessions', async () => {
    const student = await ctx.registerStudent();
    const session = await ctx.studentAgent(student.id);
    await session.get('/api/students/me').expect(200);

    await ctx.teacher.patch(`/api/students/${student.id}/status`).send({ status: 'inactive' }).expect(200);

    await session.get('/api/students/me').expect(401);
    await request(ctx.app).post('/api/auth/login').send({ identifier: student.email, password: student.temporaryPassword }).expect(403);
  });

  it('lets a student change their password', async () => {
    const student = await ctx.registerStudent();
    const agent = request.agent(ctx.app);
    await agent.post('/api/auth/login').send({ identifier: student.email, password: student.temporaryPassword }).expect(200);

    await agent.post('/api/auth/change-password').send({ currentPassword: 'incorrect', newPassword: 'new-password-123' }).expect(400);
    await agent
      .post('/api/auth/change-password')
      .send({ currentPassword: student.temporaryPassword, newPassword: 'new-password-123' })
      .expect(204);

    await request(ctx.app).post('/api/auth/login').send({ identifier: student.email, password: 'new-password-123' }).expect(200);
  });

  it('clears the session on logout', async () => {
    const response = await ctx.teacher.post('/api/auth/logout').expect(204);
    expect(String(response.headers['set-cookie'])).toMatch(/tms_session=;/);
  });

  it('issues a short-lived socket token that cannot be used as a session token', async () => {
    const { body } = await ctx.teacher.get('/api/auth/socket-token').expect(200);
    await request(ctx.app).get('/api/auth/me').set('Authorization', `Bearer ${body.data.token}`).expect(401);
  });

  it('accepts a bearer session token for API clients', async () => {
    const token = ctx.container.modules.auth.service.issueSessionToken({ userId: 'teacher', role: 'teacher', email: TEACHER_EMAIL, name: 'T' });
    await request(ctx.app).get('/api/auth/me').set('Authorization', `Bearer ${token}`).expect(200);
  });

  it('rejects tampered tokens', async () => {
    await request(ctx.app).get('/api/auth/me').set('Authorization', 'Bearer abc.def.ghi').expect(401);
  });
});

describe('Development login safety', () => {
  const baseEnv = { NODE_ENV: 'test', JWT_SECRET: 'y'.repeat(40), TEACHER_EMAIL, DATA_DIR: os.tmpdir() };

  it('refuses dev login when it is disabled', async () => {
    const config = loadConfig({ ...baseEnv, ENABLE_DEV_LOGIN: 'false' });
    const app = createApp(createContainer(config, { logger: silentLogger }));
    await request(app).post('/api/auth/dev-login').send({ role: 'teacher' }).expect(400);
  });

  it('cannot be enabled in production', () => {
    expect(() => loadConfig({ ...baseEnv, NODE_ENV: 'production', ENABLE_DEV_LOGIN: 'true' })).toThrow(
      /Dev login cannot be enabled in production/,
    );
  });
});
