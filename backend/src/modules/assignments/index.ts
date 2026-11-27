import type { ModuleContext } from '../module-context';
import type { StudentDirectory } from '../students/students.types';
import { createAssignmentsRouter } from './assignments.routes';
import { AssignmentService } from './assignments.service';
import type { Assignment, Submission } from './assignments.types';

export { AssignmentService };

export function createAssignmentsModule({ storage, events, config }: ModuleContext, students: StudentDirectory) {
  const service = new AssignmentService(
    storage.collection<Assignment>('assignments'),
    storage.collection<Submission>('submissions'),
    students,
    storage.files,
    events,
  );
  return { service, router: createAssignmentsRouter(service, config.uploads.maxBytes) };
}
