import { Router } from 'express';
import { z } from 'zod';
import { currentUser, sendCreated, sendOk, setDownloadHeaders } from '../../common/http';
import { createUploader } from '../../middleware/upload';
import type { MessagingService } from './messaging.service';

const sendSchema = z.object({ body: z.string().max(5000).default('') });
const historyQuery = z.object({ before: z.string().optional() });

/**
 * Messaging API. Messages are sent over REST (validated like any other input)
 * and delivered in real time via Socket.IO `message:new` events.
 */
export function createMessagingRouter(service: MessagingService, maxUploadBytes: number): Router {
  const router = Router();
  const upload = createUploader(maxUploadBytes, 'documents', 1);

  router.get('/conversations', async (req, res) => sendOk(res, await service.listConversations(currentUser(req))));

  router.get('/unread-count', async (req, res) => sendOk(res, { count: await service.unreadCount(currentUser(req).userId) }));

  router.get('/conversations/:studentId/messages', async (req, res) => {
    const { before } = historyQuery.parse(req.query);
    sendOk(res, await service.history(currentUser(req), String(req.params.studentId), before));
  });

  router.post('/conversations/:studentId/messages', upload.single('file'), async (req, res) => {
    const { body } = sendSchema.parse(req.body ?? {});
    sendCreated(res, await service.send(currentUser(req), String(req.params.studentId), body, req.file));
  });

  router.post('/conversations/:studentId/read', async (req, res) => {
    sendOk(res, { updated: await service.markRead(currentUser(req), String(req.params.studentId)) });
  });

  router.get('/attachments/:messageId', async (req, res) => {
    const file = await service.attachment(currentUser(req), String(req.params.messageId));
    setDownloadHeaders(res, file.name, file.mimeType);
    file.stream.pipe(res);
  });

  return router;
}
