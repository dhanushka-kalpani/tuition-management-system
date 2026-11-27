import { createTestContext, settle, type TestContext } from './helpers';

const pdf = Buffer.from('%PDF-1.4\n%test\n');
const inDays = (days: number) => new Date(Date.now() + days * 86400000).toISOString();

describe('Assignments API', () => {
  let ctx: TestContext;
  let alice: { id: string };
  let bob: { id: string };

  beforeEach(async () => {
    ctx = await createTestContext();
    alice = await ctx.registerStudent({ fullName: 'Alice' });
    bob = await ctx.registerStudent({ fullName: 'Bob' });
  });
  afterEach(() => ctx.cleanup());

  const createAssignment = (fields: Record<string, string> = {}) => {
    const request = ctx.teacher.post('/api/assignments');
    const values = { title: 'Essay', description: 'Write 500 words', dueDate: inDays(3), maxMarks: '20', ...fields };
    Object.entries(values).forEach(([key, value]) => request.field(key, value));
    return request.attach('files', pdf, { filename: 'brief.pdf', contentType: 'application/pdf' }).expect(201);
  };

  it('runs the full create → submit → evaluate workflow', async () => {
    const created = await createAssignment();
    const assignment = created.body.data;
    expect(assignment.attachments).toHaveLength(1);
    await settle(ctx);

    const agent = await ctx.studentAgent(alice.id);
    const list = await agent.get('/api/assignments').expect(200);
    expect(list.body.data[0]).toMatchObject({ id: assignment.id, status: 'pending' });
    const notifications = await agent.get('/api/notifications').expect(200);
    expect(notifications.body.data[0]).toMatchObject({ type: 'assignment', link: `/student/assignments/${assignment.id}` });

    // Student downloads the brief and submits
    await agent.get(`/api/assignments/${assignment.id}/attachments/${assignment.attachments[0].fileId}`).expect(200);
    const submission = await agent
      .post(`/api/assignments/${assignment.id}/submissions`)
      .field('comment', 'Here it is')
      .attach('files', pdf, { filename: 'essay.pdf', contentType: 'application/pdf' })
      .expect(201);
    expect(submission.body.data).toMatchObject({ late: false });

    const overview = await ctx.teacher.get(`/api/assignments/${assignment.id}/submissions`).expect(200);
    const statuses = Object.fromEntries(overview.body.data.rows.map((r: { fullName: string; status: string }) => [r.fullName, r.status]));
    expect(statuses).toEqual({ Alice: 'submitted', Bob: 'pending' });

    // Teacher downloads and evaluates
    const fileId = submission.body.data.files[0].fileId;
    await ctx.teacher.get(`/api/assignments/${assignment.id}/submissions/${submission.body.data.id}/files/${fileId}`).expect(200);
    await ctx.teacher
      .put(`/api/assignments/${assignment.id}/submissions/${submission.body.data.id}/evaluation`)
      .send({ marks: 25 })
      .expect(400);
    await ctx.teacher
      .put(`/api/assignments/${assignment.id}/submissions/${submission.body.data.id}/evaluation`)
      .send({ marks: 18, feedback: 'Great structure' })
      .expect(200);

    const detail = await agent.get(`/api/assignments/${assignment.id}`).expect(200);
    expect(detail.body.data).toMatchObject({ status: 'evaluated', submission: { marks: 18, feedback: 'Great structure' } });

    // Evaluated work cannot be resubmitted
    await agent
      .post(`/api/assignments/${assignment.id}/submissions`)
      .attach('files', pdf, { filename: 'v2.pdf', contentType: 'application/pdf' })
      .expect(400);
  });

  it('marks late submissions and blocks them when late work is not allowed', async () => {
    const lenient = (await createAssignment({ dueDate: inDays(-1), allowLateSubmissions: 'true' })).body.data;
    const strict = (await createAssignment({ dueDate: inDays(-1), allowLateSubmissions: 'false' })).body.data;
    const agent = await ctx.studentAgent(alice.id);

    const late = await agent.post(`/api/assignments/${lenient.id}/submissions`).field('comment', 'Sorry, late').expect(201);
    expect(late.body.data.late).toBe(true);
    const list = await agent.get('/api/assignments').expect(200);
    expect(list.body.data.find((a: { id: string }) => a.id === lenient.id).status).toBe('late');

    await agent.post(`/api/assignments/${strict.id}/submissions`).field('comment', 'Too late').expect(400);
  });

  it('hides assignments from students outside the selected audience', async () => {
    const targeted = (await createAssignment({ audience: 'selected', studentIds: JSON.stringify([alice.id]) })).body.data;
    const bobAgent = await ctx.studentAgent(bob.id);
    const list = await bobAgent.get('/api/assignments').expect(200);
    expect(list.body.data).toHaveLength(0);
    await bobAgent.get(`/api/assignments/${targeted.id}`).expect(404);
    await bobAgent.post(`/api/assignments/${targeted.id}/submissions`).field('comment', 'x').expect(404);
  });

  it("prevents students from downloading each other's submissions", async () => {
    const assignment = (await createAssignment()).body.data;
    const aliceAgent = await ctx.studentAgent(alice.id);
    const submission = (
      await aliceAgent
        .post(`/api/assignments/${assignment.id}/submissions`)
        .attach('files', pdf, { filename: 'mine.pdf', contentType: 'application/pdf' })
        .expect(201)
    ).body.data;

    const bobAgent = await ctx.studentAgent(bob.id);
    await bobAgent.get(`/api/assignments/${assignment.id}/submissions/${submission.id}/files/${submission.files[0].fileId}`).expect(404);
    await bobAgent.get(`/api/assignments/${assignment.id}/submissions`).expect(403);
  });

  it('rejects disallowed file types', async () => {
    await ctx.teacher
      .post('/api/assignments')
      .field('title', 'Bad')
      .field('description', 'x')
      .field('dueDate', inDays(1))
      .attach('files', Buffer.from('MZ'), { filename: 'virus.exe', contentType: 'application/octet-stream' })
      .expect(400);
  });

  it('sends deadline reminders once to students who have not submitted', async () => {
    const assignment = (await createAssignment({ dueDate: inDays(0.5) })).body.data;
    const aliceAgent = await ctx.studentAgent(alice.id);
    await aliceAgent.post(`/api/assignments/${assignment.id}/submissions`).field('comment', 'done').expect(201);

    const service = ctx.container.modules.assignments.service;
    expect(await service.runDeadlineReminders()).toBe(1);
    expect(await service.runDeadlineReminders()).toBe(0);
    await settle(ctx);

    const bobAgent = await ctx.studentAgent(bob.id);
    const bobNotes = await bobAgent.get('/api/notifications').expect(200);
    expect(bobNotes.body.data.some((n: { title: string }) => n.title === 'Assignment deadline approaching')).toBe(true);
    const aliceNotes = await aliceAgent.get('/api/notifications').expect(200);
    expect(aliceNotes.body.data.some((n: { title: string }) => n.title === 'Assignment deadline approaching')).toBe(false);
  });
});

describe('Resources API', () => {
  let ctx: TestContext;
  let alice: { id: string };
  let bob: { id: string };

  beforeEach(async () => {
    ctx = await createTestContext();
    alice = await ctx.registerStudent({ fullName: 'Alice' });
    bob = await ctx.registerStudent({ fullName: 'Bob' });
  });
  afterEach(() => ctx.cleanup());

  it('stores YouTube links with the extracted video id', async () => {
    const { body } = await ctx.teacher
      .post('/api/resources')
      .field('title', 'Quadratic equations')
      .field('type', 'youtube')
      .field('topic', 'Algebra')
      .field('url', 'https://youtu.be/dQw4w9WgXcQ')
      .expect(201);
    expect(body.data.youtubeVideoId).toBe('dQw4w9WgXcQ');

    await ctx.teacher.post('/api/resources').field('title', 'Bad video').field('type', 'youtube').field('url', 'https://example.com').expect(400);
  });

  it('uploads PDFs, filters them and lets permitted students download', async () => {
    const created = await ctx.teacher
      .post('/api/resources')
      .field('title', 'Past paper 2025')
      .field('type', 'pdf')
      .field('topic', 'Exams')
      .field('audience', 'selected')
      .field('studentIds', alice.id)
      .attach('file', pdf, { filename: 'paper.pdf', contentType: 'application/pdf' })
      .expect(201);
    const id = created.body.data.id;

    const aliceAgent = await ctx.studentAgent(alice.id);
    const aliceList = await aliceAgent.get('/api/resources?search=past').expect(200);
    expect(aliceList.body.data).toHaveLength(1);
    expect(aliceList.body.data[0].studentIds).toEqual([]); // audience list hidden from students
    const download = await aliceAgent.get(`/api/resources/${id}/download`).expect(200);
    expect(download.headers['content-type']).toBe('application/pdf');

    const bobAgent = await ctx.studentAgent(bob.id);
    expect((await bobAgent.get('/api/resources').expect(200)).body.data).toHaveLength(0);
    await bobAgent.get(`/api/resources/${id}/download`).expect(404);
    await bobAgent.delete(`/api/resources/${id}`).expect(403);
  });

  it('requires a file or link for document resources and supports editing', async () => {
    await ctx.teacher.post('/api/resources').field('title', 'Empty notes').field('type', 'note').expect(400);
    const link = await ctx.teacher
      .post('/api/resources')
      .field('title', 'Khan Academy')
      .field('type', 'link')
      .field('url', 'https://www.khanacademy.org')
      .expect(201);
    const updated = await ctx.teacher.patch(`/api/resources/${link.body.data.id}`).field('topic', 'External').expect(200);
    expect(updated.body.data).toMatchObject({ topic: 'External', url: 'https://www.khanacademy.org' });
    const cleared = await ctx.teacher.patch(`/api/resources/${link.body.data.id}`).field('topic', '').expect(200);
    expect(cleared.body.data).not.toHaveProperty('topic');

    // Switching a YouTube resource to a plain link drops the stale video id
    const video = await ctx.teacher.post('/api/resources').field('title', 'Video').field('type', 'youtube').field('url', 'https://youtu.be/dQw4w9WgXcQ').expect(201);
    const switched = await ctx.teacher.patch(`/api/resources/${video.body.data.id}`).field('type', 'link').field('url', 'https://example.com').expect(200);
    expect(switched.body.data).not.toHaveProperty('youtubeVideoId');
    await ctx.teacher.delete(`/api/resources/${link.body.data.id}`).expect(204);
  });
});
