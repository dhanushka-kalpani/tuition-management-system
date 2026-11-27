import type { EventBus } from '../../common/events';
import { TEACHER_USER_ID } from '../../common/types';
import type { NotificationService } from './notifications.service';

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';

/**
 * Translates domain events into user notifications.
 * This is the only place that decides *who* gets notified about *what*.
 */
export function registerNotificationSubscriptions(events: EventBus, notifications: NotificationService): void {
  const toTeacher = [TEACHER_USER_ID];

  events.on('student.registered', ({ fullName }) =>
    notifications.notify(toTeacher, {
      type: 'student',
      title: 'New student registered',
      body: `${fullName} has been registered.`,
      link: '/teacher/students',
    }),
  );

  events.on('assignment.created', async ({ assignmentId, title, dueDate, audience }) =>
    notifications.notify(await notifications.resolveAudience(audience), {
      type: 'assignment',
      title: 'New assignment',
      body: `"${title}" is due ${formatDateTime(dueDate)}.`,
      link: `/student/assignments/${assignmentId}`,
    }),
  );

  events.on('assignment.deadline-approaching', ({ assignmentId, title, dueDate, studentIds }) =>
    notifications.notify(studentIds, {
      type: 'assignment',
      title: 'Assignment deadline approaching',
      body: `"${title}" is due ${formatDateTime(dueDate)} and you haven't submitted yet.`,
      link: `/student/assignments/${assignmentId}`,
    }),
  );

  events.on('assignment.submitted', ({ assignmentId, title, studentName, late }) =>
    notifications.notify(toTeacher, {
      type: 'assignment',
      title: late ? 'Late assignment submission' : 'Assignment submitted',
      body: `${studentName} submitted "${title}".`,
      link: `/teacher/assignments/${assignmentId}`,
    }),
  );

  events.on('assignment.evaluated', ({ assignmentId, title, studentId, marks, maxMarks }) =>
    notifications.notify([studentId], {
      type: 'assignment',
      title: 'Assignment evaluated',
      body: `You received ${marks}/${maxMarks} for "${title}".`,
      link: `/student/assignments/${assignmentId}`,
    }),
  );

  events.on('resource.shared', async ({ title, audience }) =>
    notifications.notify(await notifications.resolveAudience(audience), {
      type: 'resource',
      title: 'New learning resource',
      body: `"${title}" has been shared with you.`,
      link: '/student/resources',
    }),
  );

  events.on('schedule.created', async ({ title, startsAt }) =>
    notifications.notify(await notifications.resolveAudience('all'), {
      type: 'schedule',
      title: 'New class scheduled',
      body: `${title} on ${formatDateTime(startsAt)}.`,
      link: '/student/schedule',
    }),
  );

  events.on('schedule.changed', async ({ title, startsAt, change }) =>
    notifications.notify(await notifications.resolveAudience('all'), {
      type: 'schedule',
      title: change === 'cancelled' ? 'Class cancelled' : 'Class schedule changed',
      body: change === 'cancelled' ? `${title} on ${formatDateTime(startsAt)} has been cancelled.` : `${title} is now on ${formatDateTime(startsAt)}.`,
      link: '/student/schedule',
    }),
  );

  events.on('schedule.upcoming', async ({ scheduleId, title, startsAt }) => {
    const input = { type: 'schedule' as const, title: 'Upcoming class', body: `${title} starts ${formatDateTime(startsAt)}.`, groupKey: `upcoming:${scheduleId}` };
    await notifications.notify(await notifications.resolveAudience('all'), { ...input, link: '/student/schedule' });
    await notifications.notify(toTeacher, { ...input, link: '/teacher/schedule' });
  });

  events.on('announcement.published', async ({ title }) =>
    notifications.notify(await notifications.resolveAudience('all'), {
      type: 'announcement',
      title: 'New announcement',
      body: title,
      link: '/student/schedule',
    }),
  );

  events.on('exam.results-published', ({ title, studentIds }) =>
    notifications.notify(studentIds, {
      type: 'exam',
      title: 'Exam results available',
      body: `Your result for "${title}" is now available.`,
      link: '/student/performance',
    }),
  );

  events.on('message.sent', ({ senderId, senderName, recipientId, preview }) =>
    notifications.notify([recipientId], {
      type: 'message',
      title: `New message from ${senderName}`,
      body: preview,
      link: recipientId === TEACHER_USER_ID ? `/teacher/messages?student=${senderId}` : '/student/messages',
      // One unread notification per conversation, however many messages arrive.
      groupKey: `message:${senderId}->${recipientId}`,
    }),
  );

  // Opening a conversation clears its "new message" notification.
  events.on('conversation.read', ({ readerId, otherPartyId }) =>
    notifications.markGroupRead(readerId, `message:${otherPartyId}->${readerId}`),
  );

  events.on('payment.reminder', ({ studentId, description, balance, dueDate, overdue }) =>
    notifications.notify([studentId], {
      type: 'payment',
      title: overdue ? 'Payment overdue' : 'Payment due soon',
      body: `${description}: balance ${balance.toFixed(2)} ${overdue ? 'was' : 'is'} due on ${dueDate}.`,
      link: '/student/payments',
    }),
  );

  events.on('payment.recorded', ({ studentId, amount }) =>
    notifications.notify([studentId], {
      type: 'payment',
      title: 'Payment received',
      body: `A payment of ${amount.toFixed(2)} has been recorded. Thank you!`,
      link: '/student/payments',
    }),
  );
}
