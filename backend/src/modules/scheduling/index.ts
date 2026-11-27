import type { ModuleContext } from '../module-context';
import { createSchedulingRouter } from './scheduling.routes';
import { SchedulingService } from './scheduling.service';
import type { Announcement, ClassSession } from './scheduling.types';

export { SchedulingService };

export function createSchedulingModule({ storage, events }: ModuleContext) {
  const service = new SchedulingService(storage.collection<ClassSession>('schedules'), storage.collection<Announcement>('announcements'), events);
  return { service, router: createSchedulingRouter(service) };
}
