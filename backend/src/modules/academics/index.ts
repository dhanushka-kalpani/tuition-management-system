import type { ModuleContext } from '../module-context';
import type { SettingsService } from '../settings/settings.service';
import type { StudentDirectory } from '../students/students.types';
import { createAcademicsRouter } from './academics.routes';
import { AcademicService } from './academics.service';
import type { Exam, Mark } from './academics.types';

export { AcademicService };

export function createAcademicsModule({ storage, events }: ModuleContext, students: StudentDirectory, settings: SettingsService) {
  const service = new AcademicService(storage.collection<Exam>('examinations'), storage.collection<Mark>('marks'), students, settings, events);
  return { service, router: createAcademicsRouter(service) };
}
