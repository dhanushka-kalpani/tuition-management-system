import { Router } from 'express';
import { currentUser, sendCreated, sendNoContent, sendOk, setDownloadHeaders } from '../../common/http';
import { teacherOnly } from '../../middleware/authorize';
import { createUploader } from '../../middleware/upload';
import { listResourcesQuerySchema, resourceInputSchema, resourceUpdateSchema, type ResourceService } from './resources.service';

/**
 * Learning resources API.
 *  Teacher: create (multipart, optional `file` field), edit, delete.
 *  Student: browse and download resources shared with them.
 */
export function createResourcesRouter(service: ResourceService, maxUploadBytes: number): Router {
  const router = Router();
  const upload = createUploader(maxUploadBytes, 'documents', 1);

  router.get('/', async (req, res) => {
    sendOk(res, await service.list(currentUser(req), listResourcesQuerySchema.parse(req.query)));
  });

  router.get('/topics', async (req, res) => sendOk(res, await service.topics(currentUser(req))));

  router.get('/:id', async (req, res) => sendOk(res, await service.get(currentUser(req), String(req.params.id))));

  router.get('/:id/download', async (req, res) => {
    const file = await service.download(currentUser(req), String(req.params.id));
    setDownloadHeaders(res, file.name, file.mimeType, req.query.inline === '1');
    if (file.size) res.setHeader('Content-Length', String(file.size));
    file.stream.pipe(res);
  });

  router.post('/', teacherOnly, upload.single('file'), async (req, res) => {
    sendCreated(res, await service.create(resourceInputSchema.parse(req.body), req.file));
  });

  router.patch('/:id', teacherOnly, upload.single('file'), async (req, res) => {
    sendOk(res, await service.update(String(req.params.id), resourceUpdateSchema.parse(req.body), req.file));
  });

  router.delete('/:id', teacherOnly, async (req, res) => {
    await service.remove(String(req.params.id));
    sendNoContent(res);
  });

  return router;
}
