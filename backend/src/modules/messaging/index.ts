import type { ModuleContext } from '../module-context';
import type { StudentDirectory } from '../students/students.types';
import { createMessagingRouter } from './messaging.routes';
import { MessagingService, type Message } from './messaging.service';

export { MessagingService };

export function createMessagingModule({ storage, events, realtime, config }: ModuleContext, students: StudentDirectory) {
  const service = new MessagingService(storage.collection<Message>('messages'), students, storage.files, realtime, events);
  return { service, router: createMessagingRouter(service, config.uploads.maxBytes) };
}
