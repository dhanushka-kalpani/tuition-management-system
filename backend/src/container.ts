import { EventBus } from './common/events';
import { consoleLogger, type Logger } from './common/logger';
import type { AppConfig } from './config/env';
import { SocketRealtimeGateway } from './realtime/realtime-gateway';
import { createStorageProvider, type StorageProvider } from './storage/storage-provider';
import { createAcademicsModule } from './modules/academics';
import { createAssignmentsModule } from './modules/assignments';
import { createAttendanceModule } from './modules/attendance';
import { createAccountService, createAuthModule } from './modules/auth';
import { createDashboardModule } from './modules/dashboard';
import { createMessagingModule } from './modules/messaging';
import type { ModuleContext } from './modules/module-context';
import { createNotificationsModule } from './modules/notifications';
import { createPaymentsModule } from './modules/payments';
import { createReportsModule } from './modules/reports';
import { createResourcesModule } from './modules/resources';
import { createSchedulingModule } from './modules/scheduling';
import { createSettingsModule } from './modules/settings';
import { createStudentsModule } from './modules/students';

export interface ContainerOptions {
  logger?: Logger;
  storage?: StorageProvider;
}

/**
 * Composition root: the single place where modules are instantiated and
 * wired together. Reading this function shows every dependency between
 * modules. When a module is extracted into its own service, its factory call
 * here is replaced by an HTTP/message client with the same interface.
 */
export function createContainer(config: AppConfig, options: ContainerOptions = {}) {
  const logger = options.logger ?? consoleLogger;
  const storage = options.storage ?? createStorageProvider(config, logger);
  const realtime = new SocketRealtimeGateway();
  const events = new EventBus(logger);
  const context: ModuleContext = { config, storage, events, realtime, logger };

  const settings = createSettingsModule(context);
  const accounts = createAccountService(context);
  const students = createStudentsModule(context, accounts);
  const auth = createAuthModule(context, accounts, students.service);
  const notifications = createNotificationsModule(context, students.service);
  const academics = createAcademicsModule(context, students.service, settings.service);
  const attendance = createAttendanceModule(context, students.service, settings.service);
  const resources = createResourcesModule(context);
  const assignments = createAssignmentsModule(context, students.service);
  const scheduling = createSchedulingModule(context);
  const payments = createPaymentsModule(context, students.service, settings.service);
  const messaging = createMessagingModule(context, students.service);
  const reports = createReportsModule(context, {
    academics: academics.service,
    attendance: attendance.service,
    payments: payments.service,
    students: students.service,
    settings: settings.service,
  });
  const dashboard = createDashboardModule(
    students.service,
    academics.service,
    attendance.service,
    assignments.service,
    scheduling.service,
    payments.service,
    resources.service,
    notifications.service,
    messaging.service,
  );

  return {
    config,
    logger,
    storage,
    events,
    realtime,
    modules: {
      settings,
      auth,
      students,
      notifications,
      academics,
      attendance,
      resources,
      assignments,
      scheduling,
      payments,
      messaging,
      reports,
      dashboard,
    },
  };
}

export type Container = ReturnType<typeof createContainer>;
