import { randomBytes } from 'node:crypto';
import { conflict, notFound } from '../../common/errors';
import type { EventBus } from '../../common/events';
import { Mutex } from '../../common/mutex';
import { matchesSearch, newId, nowIso, paginate, sortByAsc, toDateKey } from '../../common/utils';
import type { FileStore, Repository } from '../../storage/storage.types';
import type { AccountService } from '../auth/account.service';
import type { CreateStudentInput, ListStudentsQuery, UpdateStudentInput } from './students.schemas';
import type { Student, StudentDirectory, StudentStatus, StudentSummary } from './students.types';

const CODE_PREFIX = 'STU-';

/**
 * Student registration and profile management.
 * Credentials are delegated to AccountService (auth module); this service
 * only owns profile data.
 */
export class StudentService implements StudentDirectory {
  /** Serialises registrations so two students can never receive the same student code. */
  private readonly registrationLock = new Mutex();

  constructor(
    private readonly students: Repository<Student>,
    private readonly accounts: AccountService,
    private readonly files: FileStore,
    private readonly events: EventBus,
  ) {}

  async list(query: ListStudentsQuery) {
    const matches = await this.students.findMany(
      (student) =>
        (!query.status || student.status === query.status) &&
        (!query.grade || student.grade === query.grade) &&
        matchesSearch(query.search, student.fullName, student.email, student.studentCode, student.phone),
    );
    return paginate(sortByAsc(matches, (s) => s.studentCode), query.page, query.pageSize);
  }

  listAll(): Promise<Student[]> {
    return this.students.findAll();
  }

  listActive(): Promise<Student[]> {
    return this.students.findMany((student) => student.status === 'active');
  }

  findById(id: string): Promise<Student | null> {
    return this.students.findById(id);
  }

  async getById(id: string): Promise<Student> {
    const student = await this.students.findById(id);
    if (!student) throw notFound('Student');
    return student;
  }

  findByEmail(email: string): Promise<Student | null> {
    const normalised = email.trim().toLowerCase();
    return this.students.findOne((student) => student.email === normalised);
  }

  findByCode(code: string): Promise<Student | null> {
    const normalised = code.trim().toUpperCase();
    return this.students.findOne((student) => student.studentCode === normalised);
  }

  async nameMap(): Promise<Map<string, string>> {
    return new Map((await this.students.findAll()).map((student) => [student.id, student.fullName]));
  }

  /**
   * Registers a student and creates their login account.
   * Returns the generated temporary password (only time it is ever visible).
   */
  async register(input: CreateStudentInput): Promise<{ student: Student; temporaryPassword?: string }> {
    const { password, ...profile } = input;

    const student = await this.registrationLock.runExclusive(async () => {
      await this.assertEmailAvailable(profile.email);
      const now = nowIso();
      const record: Student = {
        ...profile,
        id: newId(),
        studentCode: await this.nextStudentCode(),
        enrollmentDate: profile.enrollmentDate ?? toDateKey(new Date()),
        status: 'active',
        createdAt: now,
        updatedAt: now,
      };
      return this.students.insert(record);
    });

    const temporaryPassword = password ? undefined : generateTemporaryPassword();
    try {
      await this.accounts.ensureAccount({ id: student.id, role: 'student', email: student.email, name: student.fullName });
      await this.accounts.setPassword(student.id, password ?? temporaryPassword!);
    } catch (error) {
      // Compensate: there are no cross-collection transactions, so undo the profile insert.
      await this.students.delete(student.id);
      await this.accounts.remove(student.id);
      throw error;
    }

    this.events.emit('student.registered', { studentId: student.id, fullName: student.fullName });
    return { student, temporaryPassword };
  }

  async update(id: string, input: UpdateStudentInput): Promise<Student> {
    const current = await this.getById(id);
    if (input.email && input.email !== current.email) {
      await this.assertEmailAvailable(input.email, id);
      await this.accounts.updateEmail(id, input.email);
    }
    return this.students.update(id, { ...stripUndefined(input), updatedAt: nowIso() });
  }

  async setStatus(id: string, status: StudentStatus): Promise<Student> {
    await this.getById(id);
    return this.students.update(id, { status, updatedAt: nowIso() });
  }

  async resetPassword(id: string, password?: string): Promise<{ temporaryPassword?: string }> {
    const student = await this.getById(id);
    await this.accounts.ensureAccount({ id, role: 'student', email: student.email, name: student.fullName });
    const temporaryPassword = password ? undefined : generateTemporaryPassword();
    await this.accounts.setPassword(id, password ?? temporaryPassword!);
    return { temporaryPassword };
  }

  async updateAvatar(id: string, file: { originalname: string; mimetype: string; buffer: Buffer }): Promise<Student> {
    const student = await this.getById(id);
    const stored = await this.files.save({
      folder: 'students/avatars',
      name: `${student.studentCode}-${file.originalname}`,
      mimeType: file.mimetype,
      data: file.buffer,
    });
    if (student.avatarFileId) await this.files.delete(student.avatarFileId).catch(() => undefined);
    return this.students.update(id, { avatarFileId: stored.fileId, updatedAt: nowIso() });
  }

  async getAvatar(id: string) {
    const student = await this.getById(id);
    if (!student.avatarFileId) throw notFound('Profile picture');
    return this.files.read(student.avatarFileId);
  }

  static toSummary(student: Student): StudentSummary {
    return {
      id: student.id,
      studentCode: student.studentCode,
      fullName: student.fullName,
      email: student.email,
      status: student.status,
      hasAvatar: Boolean(student.avatarFileId),
    };
  }

  private async assertEmailAvailable(email: string, exceptId?: string): Promise<void> {
    const existing = await this.findByEmail(email);
    if (existing && existing.id !== exceptId) throw conflict('A student with this email already exists');
  }

  private async nextStudentCode(): Promise<string> {
    const highest = (await this.students.findAll()).reduce((max, student) => {
      const number = Number(student.studentCode.replace(CODE_PREFIX, ''));
      return Number.isFinite(number) ? Math.max(max, number) : max;
    }, 0);
    return `${CODE_PREFIX}${String(highest + 1).padStart(4, '0')}`;
  }
}

/** 12 characters from an unambiguous alphabet (no 0/O, 1/l/I). */
function generateTemporaryPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  return Array.from(randomBytes(12), (byte) => alphabet[byte % alphabet.length]).join('');
}

function stripUndefined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}
