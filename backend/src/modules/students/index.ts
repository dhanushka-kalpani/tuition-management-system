import type { AccountService } from '../auth/account.service';
import type { ModuleContext } from '../module-context';
import { createStudentsRouter } from './students.routes';
import { StudentService } from './students.service';
import type { Student } from './students.types';

export { StudentService };
export type { Student, StudentDirectory, StudentSummary } from './students.types';

export function createStudentsModule({ storage, events, config }: ModuleContext, accounts: AccountService) {
  const service = new StudentService(storage.collection<Student>('students'), accounts, storage.files, events);
  return { service, router: createStudentsRouter(service, config.uploads.maxBytes) };
}
