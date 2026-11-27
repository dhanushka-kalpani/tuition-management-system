import type { ModuleContext } from '../module-context';
import { createResourcesRouter } from './resources.routes';
import { ResourceService, type Resource } from './resources.service';

export { ResourceService };

export function createResourcesModule({ storage, events, config }: ModuleContext) {
  const service = new ResourceService(storage.collection<Resource>('resources'), storage.files, events);
  return { service, router: createResourcesRouter(service, config.uploads.maxBytes) };
}
