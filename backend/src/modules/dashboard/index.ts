import { DashboardService } from './dashboard.service';
import { createDashboardRouter } from './dashboard.routes';

export { DashboardService };

export function createDashboardModule(...deps: ConstructorParameters<typeof DashboardService>) {
  const service = new DashboardService(...deps);
  return { service, router: createDashboardRouter(service) };
}
