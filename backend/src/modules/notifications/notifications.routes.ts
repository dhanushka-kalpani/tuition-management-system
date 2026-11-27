import { Router } from 'express';
import { z } from 'zod';
import { currentUser, sendNoContent, sendOk } from '../../common/http';
import type { NotificationService } from './notifications.service';

const listQuery = z.object({
  unreadOnly: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** Notification history for the signed-in user (teacher or student). */
export function createNotificationsRouter(service: NotificationService): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const { items, meta } = await service.list(currentUser(req).userId, listQuery.parse(req.query));
    sendOk(res, items, 200, { ...meta });
  });

  router.get('/unread-count', async (req, res) => {
    sendOk(res, { count: await service.unreadCount(currentUser(req).userId) });
  });

  router.post('/read-all', async (req, res) => {
    sendOk(res, { updated: await service.markAllRead(currentUser(req).userId) });
  });

  router.post('/:id/read', async (req, res) => {
    sendOk(res, await service.markRead(currentUser(req).userId, String(req.params.id)));
  });

  router.delete('/:id', async (req, res) => {
    await service.remove(currentUser(req).userId, String(req.params.id));
    sendNoContent(res);
  });

  return router;
}
