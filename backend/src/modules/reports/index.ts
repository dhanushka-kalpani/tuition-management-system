import type { AcademicService } from '../academics/academics.service';
import type { AttendanceService } from '../attendance/attendance.service';
import type { ModuleContext } from '../module-context';
import type { PaymentService } from '../payments/payments.service';
import type { SettingsService } from '../settings/settings.service';
import type { StudentDirectory } from '../students/students.types';
import { ReportBuilder } from './report-builders';
import { createReportsRouter } from './reports.routes';
import { ReportService } from './reports.service';

export { ReportService };

export function createReportsModule(
  { storage, logger }: ModuleContext,
  deps: { academics: AcademicService; attendance: AttendanceService; payments: PaymentService; students: StudentDirectory; settings: SettingsService },
) {
  const builder = new ReportBuilder(deps.academics, deps.attendance, deps.payments, deps.students, deps.settings);
  const service = new ReportService(builder, storage.files, logger);
  return { service, router: createReportsRouter(service) };
}
