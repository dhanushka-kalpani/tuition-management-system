import { isVisibleToStudent, toAudience } from '../../common/audience';
import { badRequest, notFound } from '../../common/errors';
import type { EventBus } from '../../common/events';
import type { AuthUser, FileReference } from '../../common/types';
import { newId, nowIso, sortByAsc, sortByDesc } from '../../common/utils';
import type { FileStore, Repository } from '../../storage/storage.types';
import type { Student, StudentDirectory } from '../students/students.types';
import { isLate, submissionBlocker, submissionStatus } from './assignments.rules';
import type { CreateAssignmentInput, UpdateAssignmentInput } from './assignments.schemas';
import type { Assignment, Submission } from './assignments.types';

type UploadedFile = { originalname: string; mimetype: string; buffer: Buffer };

const REMINDER_WINDOW_MS = 24 * 3600 * 1000;

/** Assignment lifecycle: creation, submissions, evaluation and deadline reminders. */
export class AssignmentService {
  constructor(
    private readonly assignments: Repository<Assignment>,
    private readonly submissions: Repository<Submission>,
    private readonly students: StudentDirectory,
    private readonly files: FileStore,
    private readonly events: EventBus,
  ) {}

  // ------------------------------------------------------------------ queries

  async listForTeacher() {
    const [assignments, submissions, students] = await Promise.all([
      this.assignments.findAll(),
      this.submissions.findAll(),
      this.students.listActive(),
    ]);
    return sortByDesc(assignments, (a) => a.dueDate).map((assignment) => {
      const assigned = this.assignedStudents(assignment, students).length;
      const forAssignment = submissions.filter((s) => s.assignmentId === assignment.id);
      const evaluated = forAssignment.filter((s) => s.evaluatedAt).length;
      return {
        ...assignment,
        stats: { assigned, submitted: forAssignment.length, evaluated, awaitingEvaluation: forAssignment.length - evaluated },
      };
    });
  }

  async listForStudent(studentId: string) {
    const [assignments, ownSubmissions] = await Promise.all([
      this.assignments.findMany((a) => isVisibleToStudent(a, studentId)),
      this.submissions.findMany((s) => s.studentId === studentId),
    ]);
    const byAssignment = new Map(ownSubmissions.map((s) => [s.assignmentId, s]));
    return sortByDesc(assignments, (a) => a.dueDate).map((assignment) => {
      const submission = byAssignment.get(assignment.id);
      return { ...this.studentView(assignment), status: submissionStatus(submission), submission: submission ?? null };
    });
  }

  async getForUser(user: AuthUser, id: string) {
    const assignment = await this.findVisible(user, id);
    if (user.role === 'teacher') return assignment;
    const submission = await this.submissions.findOne((s) => s.assignmentId === id && s.studentId === user.userId);
    return { ...this.studentView(assignment), status: submissionStatus(submission ?? undefined), submission };
  }

  /** Every assigned student with their submission status (teacher view). */
  async submissionsOverview(assignmentId: string) {
    const assignment = await this.getAssignment(assignmentId);
    const [submissions, students] = await Promise.all([
      this.submissions.findMany((s) => s.assignmentId === assignmentId),
      this.students.listAll(),
    ]);
    const bySubmitter = new Map(submissions.map((s) => [s.studentId, s]));
    const assignedIds = new Set(this.assignedStudents(assignment, students.filter((s) => s.status === 'active')).map((s) => s.id));

    const rows = students
      .filter((student) => assignedIds.has(student.id) || bySubmitter.has(student.id))
      .map((student) => {
        const submission = bySubmitter.get(student.id);
        return {
          studentId: student.id,
          studentCode: student.studentCode,
          fullName: student.fullName,
          status: submissionStatus(submission),
          submission: submission ?? null,
        };
      });
    return { assignment, rows: sortByAsc(rows, (r) => r.studentCode) };
  }

  async studentHistory(studentId: string) {
    return this.listForStudent(studentId);
  }

  async pendingEvaluationCount(): Promise<number> {
    return this.submissions.count((s) => !s.evaluatedAt);
  }

  async recentSubmissions(limit: number) {
    const [submissions, assignments, names] = await Promise.all([
      this.submissions.findMany((s) => !s.evaluatedAt),
      this.assignments.findAll(),
      this.students.nameMap(),
    ]);
    const titles = new Map(assignments.map((a) => [a.id, a.title]));
    return sortByDesc(submissions, (s) => s.submittedAt)
      .slice(0, limit)
      .map((s) => ({
        submissionId: s.id,
        assignmentId: s.assignmentId,
        assignmentTitle: titles.get(s.assignmentId) ?? 'Assignment',
        studentId: s.studentId,
        studentName: names.get(s.studentId) ?? 'Student',
        submittedAt: s.submittedAt,
        late: s.late,
      }));
  }

  // ------------------------------------------------------------------ teacher commands

  async create(input: CreateAssignmentInput, uploads: UploadedFile[]): Promise<Assignment> {
    const attachments = await this.storeFiles('assignments/attachments', uploads);
    const now = nowIso();
    const assignment = await this.assignments.insert({
      ...input,
      dueDate: new Date(input.dueDate).toISOString(),
      studentIds: input.audience === 'all' ? [] : input.studentIds,
      attachments,
      id: newId(),
      createdAt: now,
      updatedAt: now,
    });
    this.events.emit('assignment.created', {
      assignmentId: assignment.id,
      title: assignment.title,
      dueDate: assignment.dueDate,
      audience: toAudience(assignment),
    });
    return assignment;
  }

  async update(id: string, input: UpdateAssignmentInput, uploads: UploadedFile[]): Promise<Assignment> {
    const current = await this.getAssignment(id);
    const { removeAttachmentIds = [], ...changes } = input;
    if (changes.maxMarks !== undefined) {
      const highest = Math.max(0, ...(await this.submissions.findMany((s) => s.assignmentId === id)).map((s) => s.marks ?? 0));
      if (highest > changes.maxMarks) throw badRequest(`Maximum marks cannot be below an awarded mark (${highest})`);
    }
    const added = await this.storeFiles('assignments/attachments', uploads);
    const removed = current.attachments.filter((file) => removeAttachmentIds.includes(file.fileId));
    const audience = changes.audience ?? current.audience;
    const dueDate = changes.dueDate ? new Date(changes.dueDate).toISOString() : current.dueDate;

    const updated = await this.assignments.update(id, (assignment) => ({
      ...assignment,
      ...Object.fromEntries(Object.entries(changes).filter(([, v]) => v !== undefined)),
      dueDate,
      audience,
      studentIds: audience === 'all' ? [] : (changes.studentIds ?? assignment.studentIds),
      attachments: [...assignment.attachments.filter((f) => !removeAttachmentIds.includes(f.fileId)), ...added],
      // A moved deadline deserves a fresh reminder.
      reminderSentAt: dueDate !== current.dueDate ? undefined : assignment.reminderSentAt,
      updatedAt: nowIso(),
    }));
    await this.deleteFiles(removed);
    return updated;
  }

  async remove(id: string): Promise<void> {
    const assignment = await this.getAssignment(id);
    const submissions = await this.submissions.findMany((s) => s.assignmentId === id);
    await this.submissions.deleteMany((s) => s.assignmentId === id);
    await this.assignments.delete(id);
    await this.deleteFiles([...assignment.attachments, ...submissions.flatMap((s) => s.files)]);
  }

  async evaluate(assignmentId: string, submissionId: string, input: { marks: number; feedback?: string }): Promise<Submission> {
    const assignment = await this.getAssignment(assignmentId);
    const submission = await this.submissions.findById(submissionId);
    if (!submission || submission.assignmentId !== assignmentId) throw notFound('Submission');
    if (input.marks > assignment.maxMarks) throw badRequest(`Marks cannot exceed ${assignment.maxMarks}`);

    const evaluated = await this.submissions.update(submissionId, {
      marks: input.marks,
      feedback: input.feedback,
      evaluatedAt: nowIso(),
      updatedAt: nowIso(),
    });
    this.events.emit('assignment.evaluated', {
      assignmentId,
      title: assignment.title,
      studentId: submission.studentId,
      marks: input.marks,
      maxMarks: assignment.maxMarks,
    });
    return evaluated;
  }

  // ------------------------------------------------------------------ student commands

  /** Submits (or re-submits, until evaluated) an assignment. Re-submission replaces earlier files. */
  async submit(student: AuthUser, assignmentId: string, uploads: UploadedFile[], comment?: string, now = new Date()): Promise<Submission> {
    const assignment = await this.findVisible(student, assignmentId);
    if (uploads.length === 0 && !comment) throw badRequest('Attach at least one file or write a comment');
    const existing = (await this.submissions.findOne((s) => s.assignmentId === assignmentId && s.studentId === student.userId)) ?? undefined;
    const blocker = submissionBlocker(assignment, existing, now);
    if (blocker) throw badRequest(blocker);

    const files = await this.storeFiles('assignments/submissions', uploads);
    const late = isLate(now, assignment.dueDate);
    const timestamp = now.toISOString();

    let submission: Submission;
    if (existing) {
      submission = await this.submissions.update(existing.id, { files, comment, late, submittedAt: timestamp, updatedAt: timestamp });
      await this.deleteFiles(existing.files);
    } else {
      submission = await this.submissions.insert({
        id: newId(),
        assignmentId,
        studentId: student.userId,
        files,
        comment,
        late,
        submittedAt: timestamp,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    this.events.emit('assignment.submitted', { assignmentId, title: assignment.title, studentId: student.userId, studentName: student.name, late });
    return submission;
  }

  // ------------------------------------------------------------------ files

  async attachment(user: AuthUser, assignmentId: string, fileId: string) {
    const assignment = await this.findVisible(user, assignmentId);
    if (!assignment.attachments.some((f) => f.fileId === fileId)) throw notFound('Attachment');
    return this.files.read(fileId);
  }

  async submissionFile(user: AuthUser, assignmentId: string, submissionId: string, fileId: string) {
    const submission = await this.submissions.findById(submissionId);
    const allowed = submission && submission.assignmentId === assignmentId && (user.role === 'teacher' || submission.studentId === user.userId);
    if (!allowed || !submission.files.some((f) => f.fileId === fileId)) throw notFound('File');
    return this.files.read(fileId);
  }

  // ------------------------------------------------------------------ jobs

  /** Reminds students who haven't submitted when a deadline is within 24 hours. Each assignment is reminded once. */
  async runDeadlineReminders(now = new Date()): Promise<number> {
    const windowEnd = now.getTime() + REMINDER_WINDOW_MS;
    const due = await this.assignments.findMany((a) => {
      const dueAt = new Date(a.dueDate).getTime();
      return !a.reminderSentAt && dueAt > now.getTime() && dueAt <= windowEnd;
    });
    if (due.length === 0) return 0;

    const [students, submissions] = await Promise.all([this.students.listActive(), this.submissions.findAll()]);
    for (const assignment of due) {
      const submitted = new Set(submissions.filter((s) => s.assignmentId === assignment.id).map((s) => s.studentId));
      const studentIds = this.assignedStudents(assignment, students).map((s) => s.id).filter((id) => !submitted.has(id));
      if (studentIds.length) {
        this.events.emit('assignment.deadline-approaching', { assignmentId: assignment.id, title: assignment.title, dueDate: assignment.dueDate, studentIds });
      }
    }
    const dueIds = new Set(due.map((a) => a.id));
    await this.assignments.updateMany((a) => dueIds.has(a.id), { reminderSentAt: now.toISOString() });
    return due.length;
  }

  // ------------------------------------------------------------------ helpers

  private async getAssignment(id: string): Promise<Assignment> {
    const assignment = await this.assignments.findById(id);
    if (!assignment) throw notFound('Assignment');
    return assignment;
  }

  private async findVisible(user: AuthUser, id: string): Promise<Assignment> {
    const assignment = await this.assignments.findById(id);
    if (!assignment || (user.role === 'student' && !isVisibleToStudent(assignment, user.userId))) throw notFound('Assignment');
    return assignment;
  }

  private assignedStudents(assignment: Assignment, activeStudents: Student[]): Student[] {
    return activeStudents.filter((s) => isVisibleToStudent(assignment, s.id));
  }

  /** Hides the audience list from students. */
  private studentView(assignment: Assignment): Assignment {
    return { ...assignment, studentIds: [] };
  }

  private storeFiles(folder: 'assignments/attachments' | 'assignments/submissions', uploads: UploadedFile[]): Promise<FileReference[]> {
    return Promise.all(uploads.map((file) => this.files.save({ folder, name: file.originalname, mimeType: file.mimetype, data: file.buffer })));
  }

  private async deleteFiles(files: FileReference[]): Promise<void> {
    await Promise.all(files.map((file) => this.files.delete(file.fileId).catch(() => undefined)));
  }
}
