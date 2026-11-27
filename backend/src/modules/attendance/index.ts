import type { ModuleContext } from '../module-context';
import type { SettingsService } from '../settings/settings.service';
import type { StudentDirectory } from '../students/students.types';
import { createAttendanceRouter } from './attendance.routes';
import { AttendanceService } from './attendance.service';
import type { AttendanceSession } from './attendance.types';

export { AttendanceService };

export function createAttendanceModule({ storage }: ModuleContext, students: StudentDirectory, settings: SettingsService) {
  const service = new AttendanceService(storage.collection<AttendanceSession>('attendance'), students, settings);
  return { service, router: createAttendanceRouter(service) };
}
