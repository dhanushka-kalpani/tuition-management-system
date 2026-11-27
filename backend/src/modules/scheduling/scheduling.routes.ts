import { Router } from 'express';
import { sendCreated, sendNoContent, sendOk } from '../../common/http';
import { teacherOnly } from '../../middleware/authorize';
import {
  announcementSchema,
  cancelClassSchema,
  createClassSchema,
  listClassesQuerySchema,
  updateClassSchema,
} from './scheduling.schemas';
import type { SchedulingService } from './scheduling.service';

/**
 * Scheduling API. Everyone can read the timetable and announcements;
 * only the teacher can change them.
 */
export function createSchedulingRouter(service: SchedulingService): Router {
  const router = Router();

  router.get('/classes', async (req, res) => sendOk(res, await service.list(listClassesQuerySchema.parse(req.query))));
  router.get('/classes/upcoming', async (_req, res) => sendOk(res, await service.upcoming(10)));
  router.get('/classes/:id', async (req, res) => sendOk(res, await service.get(String(req.params.id))));

  router.post('/classes', teacherOnly, async (req, res) => {
    sendCreated(res, await service.create(createClassSchema.parse(req.body)));
  });
  router.patch('/classes/:id', teacherOnly, async (req, res) => {
    sendOk(res, await service.update(String(req.params.id), updateClassSchema.parse(req.body)));
  });
  router.post('/classes/:id/cancel', teacherOnly, async (req, res) => {
    const { reason } = cancelClassSchema.parse(req.body ?? {});
    sendOk(res, await service.cancel(String(req.params.id), reason));
  });
  router.post('/classes/:id/restore', teacherOnly, async (req, res) => {
    sendOk(res, await service.restore(String(req.params.id)));
  });
  router.delete('/classes/:id', teacherOnly, async (req, res) => {
    await service.remove(String(req.params.id));
    sendNoContent(res);
  });

  router.get('/announcements', async (_req, res) => sendOk(res, await service.listAnnouncements()));
  router.post('/announcements', teacherOnly, async (req, res) => {
    sendCreated(res, await service.createAnnouncement(announcementSchema.parse(req.body)));
  });
  router.patch('/announcements/:id', teacherOnly, async (req, res) => {
    sendOk(res, await service.updateAnnouncement(String(req.params.id), announcementSchema.partial().parse(req.body)));
  });
  router.delete('/announcements/:id', teacherOnly, async (req, res) => {
    await service.removeAnnouncement(String(req.params.id));
    sendNoContent(res);
  });

  return router;
}
