import type { Logger } from './logger';

/**
 * Domain events published by modules.
 *
 * Modules announce that something happened (e.g. "assignment.created") rather
 * than calling the notification module directly. This keeps modules decoupled:
 * the publisher does not know who reacts. If a module is later extracted into
 * its own service, this in-process bus can be replaced by a message broker
 * with the same event names and payloads.
 *
 * `studentIds: 'all'` means "every active student".
 */
export type Audience = string[] | 'all';

export interface DomainEvents {
  'student.registered': { studentId: string; fullName: string };
  'assignment.created': { assignmentId: string; title: string; dueDate: string; audience: Audience };
  'assignment.deadline-approaching': { assignmentId: string; title: string; dueDate: string; studentIds: string[] };
  'assignment.submitted': { assignmentId: string; title: string; studentId: string; studentName: string; late: boolean };
  'assignment.evaluated': { assignmentId: string; title: string; studentId: string; marks: number; maxMarks: number };
  'resource.shared': { resourceId: string; title: string; audience: Audience };
  'schedule.created': { scheduleId: string; title: string; startsAt: string };
  'schedule.changed': { scheduleId: string; title: string; startsAt: string; change: 'updated' | 'cancelled' };
  'schedule.upcoming': { scheduleId: string; title: string; startsAt: string };
  'announcement.published': { announcementId: string; title: string };
  'exam.results-published': { examId: string; title: string; studentIds: string[] };
  'message.sent': { messageId: string; senderId: string; senderName: string; recipientId: string; preview: string };
  'conversation.read': { readerId: string; otherPartyId: string };
  'payment.reminder': { chargeId: string; studentId: string; description: string; balance: number; dueDate: string; overdue: boolean };
  'payment.recorded': { paymentId: string; studentId: string; amount: number };
}

export type EventName = keyof DomainEvents;
type Handler<K extends EventName> = (payload: DomainEvents[K]) => void | Promise<void>;

export class EventBus {
  private handlers = new Map<EventName, Array<Handler<EventName>>>();
  private pending = new Set<Promise<void>>();

  constructor(private readonly logger: Logger) {}

  on<K extends EventName>(event: K, handler: Handler<K>): void {
    const list = this.handlers.get(event) ?? [];
    list.push(handler as Handler<EventName>);
    this.handlers.set(event, list);
  }

  /**
   * Fire-and-forget publish. Handler failures are logged, never propagated, so
   * a failing notification can't roll back the business operation that caused it.
   */
  emit<K extends EventName>(event: K, payload: DomainEvents[K]): void {
    for (const handler of this.handlers.get(event) ?? []) {
      const run = Promise.resolve()
        .then(() => handler(payload))
        .catch((error: unknown) =>
          this.logger.error(`Event handler failed for "${event}"`, { error: (error as Error).message }),
        )
        .finally(() => this.pending.delete(run));
      this.pending.add(run);
    }
  }

  /** Resolves once all in-flight handlers finish. Used by tests and graceful shutdown. */
  async drain(): Promise<void> {
    while (this.pending.size > 0) {
      await Promise.all([...this.pending]);
    }
  }
}
