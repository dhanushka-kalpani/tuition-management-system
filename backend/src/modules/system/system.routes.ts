import { Router } from 'express';
import { sendCreated, sendOk } from '../../common/http';
import { teacherOnly } from '../../middleware/authorize';
import type { StorageProvider } from '../../storage/storage-provider';

/** Teacher-only storage status and backup/restore operations. */
export function createSystemRouter(storage: StorageProvider): Router {
  const router = Router();
  router.use(teacherOnly);

  router.get('/storage', async (_req, res) => sendOk(res, await storage.status()));
  router.get('/backups', async (_req, res) => sendOk(res, await storage.backups.listBackups()));
  router.post('/backups', async (_req, res) => sendCreated(res, await storage.backups.createBackup('manual')));
  router.post('/backups/:id/restore', async (req, res) => {
    sendOk(res, await storage.backups.restoreBackup(String(req.params.id)));
  });

  return router;
}
