import type { ModuleContext } from '../module-context';
import type { SettingsService } from '../settings/settings.service';
import type { StudentDirectory } from '../students/students.types';
import { createPaymentsRouter } from './payments.routes';
import { PaymentService } from './payments.service';
import type { Charge, FeePlan, Payment } from './payments.types';

export { PaymentService };

export function createPaymentsModule({ storage, events }: ModuleContext, students: StudentDirectory, settings: SettingsService) {
  const service = new PaymentService(
    storage.collection<FeePlan>('fee-plans'),
    storage.collection<Charge>('charges'),
    storage.collection<Payment>('payments'),
    students,
    settings,
    events,
  );
  return { service, router: createPaymentsRouter(service) };
}
