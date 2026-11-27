import type { AddressInfo } from 'node:net';
import http from 'node:http';
import { io as connect, type Socket } from 'socket.io-client';
import { attachSocketServer } from '../src/realtime/socket-server';
import { createTestContext, settle, type TestContext } from './helpers';

describe('Messaging API', () => {
  let ctx: TestContext;
  let alice: { id: string };
  let bob: { id: string };

  beforeEach(async () => {
    ctx = await createTestContext();
    alice = await ctx.registerStudent({ fullName: 'Alice' });
    bob = await ctx.registerStudent({ fullName: 'Bob' });
  });
  afterEach(() => ctx.cleanup());

  it('exchanges messages with history, unread counts and read receipts', async () => {
    const agent = await ctx.studentAgent(alice.id);
    await agent.post(`/api/messages/conversations/${alice.id}/messages`).send({ body: 'Hello teacher' }).expect(201);
    await agent.post(`/api/messages/conversations/${alice.id}/messages`).send({ body: 'Are you there?' }).expect(201);
    await settle(ctx);

    expect((await ctx.teacher.get('/api/messages/unread-count').expect(200)).body.data.count).toBe(2);
    const conversations = await ctx.teacher.get('/api/messages/conversations').expect(200);
    expect(conversations.body.data[0]).toMatchObject({ studentId: alice.id, unreadCount: 2, lastMessage: { body: 'Are you there?' } });

    // Only one notification for the burst of messages
    const notes = await ctx.teacher.get('/api/notifications?unreadOnly=true').expect(200);
    expect(notes.body.data.filter((n: { type: string }) => n.type === 'message')).toHaveLength(1);

    await ctx.teacher.post(`/api/messages/conversations/${alice.id}/read`).expect(200);
    await settle(ctx);
    expect((await ctx.teacher.get('/api/messages/unread-count').expect(200)).body.data.count).toBe(0);
    const afterRead = await ctx.teacher.get('/api/notifications?unreadOnly=true').expect(200);
    expect(afterRead.body.data.filter((n: { type: string }) => n.type === 'message')).toHaveLength(0);

    await ctx.teacher.post(`/api/messages/conversations/${alice.id}/messages`).send({ body: 'Yes, how can I help?' }).expect(201);
    const history = await agent.get(`/api/messages/conversations/${alice.id}/messages`).expect(200);
    expect(history.body.data.messages.map((m: { body: string }) => m.body)).toEqual(['Hello teacher', 'Are you there?', 'Yes, how can I help?']);
    expect(history.body.data.messages[0].readAt).toBeTruthy();
  });

  it("blocks students from reading or writing other students' conversations", async () => {
    const agent = await ctx.studentAgent(alice.id);
    await agent.get(`/api/messages/conversations/${bob.id}/messages`).expect(403);
    await agent.post(`/api/messages/conversations/${bob.id}/messages`).send({ body: 'hi' }).expect(403);
  });

  it('supports file attachments with access control', async () => {
    const agent = await ctx.studentAgent(alice.id);
    const sent = await agent
      .post(`/api/messages/conversations/${alice.id}/messages`)
      .field('body', '')
      .attach('file', Buffer.from('%PDF-1.4'), { filename: 'homework.pdf', contentType: 'application/pdf' })
      .expect(201);
    const messageId = sent.body.data.id;
    await ctx.teacher.get(`/api/messages/attachments/${messageId}`).expect(200);
    const bobAgent = await ctx.studentAgent(bob.id);
    await bobAgent.get(`/api/messages/attachments/${messageId}`).expect(403);
  });

  it('delivers messages in real time over Socket.IO', async () => {
    const server = http.createServer(ctx.app);
    const io = attachSocketServer(
      server,
      ctx.container.config,
      ctx.container.modules.auth.service,
      ctx.container.modules.messaging.service,
      ctx.container.realtime,
      ctx.container.logger,
    );
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;

    const tokenResponse = await ctx.teacher.get('/api/auth/socket-token').expect(200);
    const client: Socket = connect(`http://localhost:${port}`, { auth: { token: tokenResponse.body.data.token }, transports: ['websocket'] });
    try {
      await new Promise<void>((resolve, reject) => {
        client.on('connect', () => resolve());
        client.on('connect_error', reject);
      });
      const received = new Promise<{ body: string }>((resolve) => client.on('message:new', resolve));
      const agent = await ctx.studentAgent(alice.id);
      await agent.post(`/api/messages/conversations/${alice.id}/messages`).send({ body: 'Live!' }).expect(201);
      expect((await received).body).toBe('Live!');

      // A socket without a valid token is rejected
      const intruder = connect(`http://localhost:${port}`, { auth: { token: 'bad' }, transports: ['websocket'] });
      const error = await new Promise<Error>((resolve) => intruder.on('connect_error', resolve));
      expect(error.message).toBe('unauthorized');
      intruder.close();
    } finally {
      client.close();
      io.close();
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('Reports API', () => {
  let ctx: TestContext;
  let alice: { id: string };
  let bob: { id: string };

  beforeEach(async () => {
    ctx = await createTestContext();
    alice = await ctx.registerStudent({ fullName: 'Alice' });
    bob = await ctx.registerStudent({ fullName: 'Bob' });
    const exam = await ctx.teacher.post('/api/academics/exams').send({ title: 'Mid term', subject: 'Maths', examDate: '2026-03-01', maxMarks: 100 });
    await ctx.teacher.put(`/api/academics/exams/${exam.body.data.id}/marks`).send({ entries: [{ studentId: alice.id, score: 82 }, { studentId: bob.id, score: 47 }] });
    await ctx.teacher.post('/api/attendance/sessions').send({
      date: '2026-03-02',
      title: 'Week 1',
      records: [{ studentId: alice.id, status: 'present' }, { studentId: bob.id, status: 'absent' }],
    });
  });
  afterEach(() => ctx.cleanup());

  const binary = (res: { on: (event: string, cb: (chunk?: Buffer) => void) => void }, callback: (error: Error | null, body: Buffer) => void) => {
    const chunks: Buffer[] = [];
    res.on('data', (chunk) => chunks.push(chunk as Buffer));
    res.on('end', () => callback(null, Buffer.concat(chunks)));
  };

  it('generates PDF, Excel and CSV class reports', async () => {
    const pdf = await ctx.teacher.get('/api/reports/class-performance?format=pdf').buffer(true).parse(binary).expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

    const xlsx = await ctx.teacher.get('/api/reports/attendance?format=xlsx').buffer(true).parse(binary).expect(200);
    expect((xlsx.body as Buffer).subarray(0, 2).toString()).toBe('PK'); // xlsx is a zip container

    const csv = await ctx.teacher.get('/api/reports/class-performance?format=csv').buffer(true).parse(binary).expect(200);
    const text = (csv.body as Buffer).toString('utf8');
    expect(text).toContain('Student ranking');
    expect(text).toContain('Alice');
  });

  it('generates every report type as PDF', async () => {
    const exams = await ctx.teacher.get('/api/academics/exams');
    const examId = exams.body.data[0].id;
    const urls = [
      `/api/reports/student-academic?studentId=${alice.id}`,
      `/api/reports/exam-results?examId=${examId}`,
      '/api/reports/attendance-monthly?month=2026-03',
      `/api/reports/attendance?studentId=${alice.id}`,
      '/api/reports/payments',
      `/api/reports/payments?studentId=${alice.id}`,
      '/api/reports/outstanding-payments',
    ];
    for (const url of urls) {
      const response = await ctx.teacher.get(url).buffer(true).parse(binary);
      expect([url, response.status]).toEqual([url, 200]);
    }
  });

  it('archives a copy to storage when requested by the teacher', async () => {
    const response = await ctx.teacher.get('/api/reports/outstanding-payments?format=pdf&archive=true').buffer(true).parse(binary).expect(200);
    expect(response.headers['x-archived-file-id']).toBeTruthy();
  });

  it('restricts students to reports about themselves', async () => {
    const agent = await ctx.studentAgent(alice.id);
    const catalog = await agent.get('/api/reports').expect(200);
    expect(catalog.body.data.map((r: { type: string }) => r.type).sort()).toEqual(['attendance', 'payments', 'student-academic']);

    const own = await agent.get('/api/reports/student-academic?format=csv').buffer(true).parse(binary).expect(200);
    expect((own.body as Buffer).toString()).toContain('Mid term');

    await agent.get(`/api/reports/student-academic?studentId=${bob.id}`).expect(403);
    await agent.get('/api/reports/class-performance').expect(403);
    await agent.get('/api/reports/outstanding-payments').expect(403);

    // Class-level attendance is forced to the student's own record
    const attendance = await agent.get('/api/reports/attendance?format=csv').buffer(true).parse(binary).expect(200);
    expect((attendance.body as Buffer).toString()).not.toContain('Bob');
  });
});
