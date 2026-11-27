import { Router } from 'express';
import { sendOk } from '../../common/http';
import { teacherOnly } from '../../middleware/authorize';
import { updateSettingsSchema, type SettingsService } from './settings.service';

export function createSettingsRouter(service: SettingsService): Router {
  const router = Router();
  router.get('/', async (_req, res) => sendOk(res, await service.get()));
  router.put('/', teacherOnly, async (req, res) => sendOk(res, await service.update(updateSettingsSchema.parse(req.body))));
  return router;
}
