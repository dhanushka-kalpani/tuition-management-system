import type { ModuleContext } from '../module-context';
import { createSettingsRouter } from './settings.routes';
import { SettingsService, type ClassSettings } from './settings.service';

export { SettingsService, type ClassSettings };

export function createSettingsModule({ storage }: ModuleContext) {
  const service = new SettingsService(storage.collection<ClassSettings>('settings'));
  return { service, router: createSettingsRouter(service) };
}
