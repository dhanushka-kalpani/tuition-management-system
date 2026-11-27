import type { ModuleContext } from '../module-context';
import type { StudentDirectory } from '../students/students.types';
import { createNotificationsRouter } from './notifications.routes';
import { NotificationService, type Notification } from './notifications.service';
import { registerNotificationSubscriptions } from './notifications.subscriptions';

export { NotificationService, type Notification };

export function createNotificationsModule({ storage, events, realtime }: ModuleContext, students: StudentDirectory) {
  const service = new NotificationService(storage.collection<Notification>('notifications'), students, realtime);
  registerNotificationSubscriptions(events, service);
  return { service, router: createNotificationsRouter(service) };
}
