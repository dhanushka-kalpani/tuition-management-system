import type { EventBus } from '../common/events';
import type { Logger } from '../common/logger';
import type { AppConfig } from '../config/env';
import type { RealtimeGateway } from '../realtime/realtime-gateway';
import type { StorageProvider } from '../storage/storage-provider';

/**
 * Shared infrastructure handed to every module factory.
 * Modules receive other modules' services explicitly as extra arguments,
 * which makes every cross-module dependency visible in container.ts.
 */
export interface ModuleContext {
  config: AppConfig;
  storage: StorageProvider;
  events: EventBus;
  realtime: RealtimeGateway;
  logger: Logger;
}
