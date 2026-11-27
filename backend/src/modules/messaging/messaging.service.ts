import { badRequest, forbidden, notFound } from '../../common/errors';
import type { EventBus } from '../../common/events';
import { TEACHER_USER_ID, type AuthUser, type BaseEntity, type FileReference } from '../../common/types';
import { newId, nowIso, sortByAsc, sortByDesc } from '../../common/utils';
import type { RealtimeGateway } from '../../realtime/realtime-gateway';
import type { FileStore, Repository } from '../../storage/storage.types';
import type { StudentDirectory } from '../students/students.types';

/**
 * A message in a teacher↔student conversation.
 * There is exactly one teacher, so a conversation is identified by the student id.
 */
export interface Message extends BaseEntity {
  studentId: string;
  senderId: string;
  recipientId: string;
  body: string;
  attachment?: FileReference;
  readAt?: string;
}

type UploadedFile = { originalname: string; mimetype: string; buffer: Buffer };

const PAGE_SIZE = 50;

export class MessagingService {
  constructor(
    private readonly messages: Repository<Message>,
    private readonly students: StudentDirectory,
    private readonly files: FileStore,
    private readonly realtime: RealtimeGateway,
    private readonly events: EventBus,
  ) {}

  /** Teacher: one row per student (active students and anyone with history). Student: their single thread. */
  async listConversations(user: AuthUser) {
    if (user.role === 'student') {
      const thread = await this.messages.findMany((m) => m.studentId === user.userId);
      return [
        {
          studentId: user.userId,
          participant: { id: TEACHER_USER_ID, name: 'Teacher', role: 'teacher' as const },
          lastMessage: sortByDesc(thread, (m) => m.createdAt)[0] ?? null,
          unreadCount: thread.filter((m) => m.recipientId === user.userId && !m.readAt).length,
          online: this.realtime.isOnline(TEACHER_USER_ID),
        },
      ];
    }

    const [students, all] = await Promise.all([this.students.listAll(), this.messages.findAll()]);
    const byStudent = new Map<string, Message[]>();
    for (const message of all) byStudent.set(message.studentId, [...(byStudent.get(message.studentId) ?? []), message]);

    const rows = students
      .filter((s) => s.status === 'active' || byStudent.has(s.id))
      .map((student) => {
        const thread = byStudent.get(student.id) ?? [];
        const lastMessage = sortByDesc(thread, (m) => m.createdAt)[0] ?? null;
        return {
          studentId: student.id,
          participant: { id: student.id, name: student.fullName, role: 'student' as const, studentCode: student.studentCode, hasAvatar: Boolean(student.avatarFileId) },
          lastMessage,
          unreadCount: thread.filter((m) => m.recipientId === TEACHER_USER_ID && !m.readAt).length,
          online: this.realtime.isOnline(student.id),
        };
      });
    // Most recent conversations first, then students without messages alphabetically.
    return rows.sort(
      (a, b) =>
        (b.lastMessage?.createdAt ?? '').localeCompare(a.lastMessage?.createdAt ?? '') ||
        a.participant.name.localeCompare(b.participant.name),
    );
  }

  /** Paginated history, newest page first; pass `before` (ISO time) to load older messages. */
  async history(user: AuthUser, studentId: string, before?: string) {
    await this.assertParticipant(user, studentId);
    const thread = await this.messages.findMany((m) => m.studentId === studentId && (!before || m.createdAt < before));
    const page = sortByDesc(thread, (m) => m.createdAt).slice(0, PAGE_SIZE);
    return { messages: sortByAsc(page, (m) => m.createdAt), hasMore: thread.length > PAGE_SIZE };
  }

  async send(user: AuthUser, studentId: string, body: string, file?: UploadedFile): Promise<Message> {
    await this.assertParticipant(user, studentId);
    const text = body.trim();
    if (!text && !file) throw badRequest('Message cannot be empty');

    const attachment = file
      ? await this.files.save({ folder: 'messages/attachments', name: file.originalname, mimeType: file.mimetype, data: file.buffer })
      : undefined;
    const now = nowIso();
    const message = await this.messages.insert({
      id: newId(),
      studentId,
      senderId: user.userId,
      recipientId: user.role === 'teacher' ? studentId : TEACHER_USER_ID,
      body: text,
      attachment,
      createdAt: now,
      updatedAt: now,
    });

    // Deliver to the recipient and echo to the sender's other open tabs.
    this.realtime.emitToUser(message.recipientId, 'message:new', message);
    this.realtime.emitToUser(message.senderId, 'message:new', message);
    this.events.emit('message.sent', {
      messageId: message.id,
      senderId: user.userId,
      senderName: user.name,
      recipientId: message.recipientId,
      preview: text ? text.slice(0, 120) : `📎 ${attachment!.name}`,
    });
    return message;
  }

  /** Marks everything the user has received in this conversation as read and tells the other side. */
  async markRead(user: AuthUser, studentId: string): Promise<number> {
    await this.assertParticipant(user, studentId);
    const readAt = nowIso();
    const updated = await this.messages.updateMany(
      (m) => m.studentId === studentId && m.recipientId === user.userId && !m.readAt,
      { readAt, updatedAt: readAt },
    );
    const otherParty = user.role === 'teacher' ? studentId : TEACHER_USER_ID;
    if (updated > 0) {
      this.realtime.emitToUser(otherParty, 'message:read', { studentId, readerId: user.userId, readAt });
    }
    this.events.emit('conversation.read', { readerId: user.userId, otherPartyId: otherParty });
    return updated;
  }

  unreadCount(userId: string): Promise<number> {
    return this.messages.count((m) => m.recipientId === userId && !m.readAt);
  }

  async attachment(user: AuthUser, messageId: string) {
    const message = await this.messages.findById(messageId);
    if (!message?.attachment) throw notFound('Attachment');
    await this.assertParticipant(user, message.studentId);
    return this.files.read(message.attachment.fileId);
  }

  /** Relays a "typing…" indicator to the other participant (no persistence). */
  async relayTyping(user: AuthUser, studentId: string, isTyping: boolean): Promise<void> {
    await this.assertParticipant(user, studentId);
    const otherParty = user.role === 'teacher' ? studentId : TEACHER_USER_ID;
    this.realtime.emitToUser(otherParty, 'typing', { studentId, userId: user.userId, isTyping });
  }

  private async assertParticipant(user: AuthUser, studentId: string): Promise<void> {
    if (user.role === 'student' && user.userId !== studentId) throw forbidden('You can only access your own conversation');
    if (user.role === 'teacher' && !(await this.students.findById(studentId))) throw notFound('Student');
  }
}
