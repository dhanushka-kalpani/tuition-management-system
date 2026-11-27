import { Router, type RequestHandler } from 'express';
import { currentUser, resolveStudentScope, sendCreated, sendOk, setDownloadHeaders } from '../../common/http';
import { badRequest } from '../../common/errors';
import { teacherOnly } from '../../middleware/authorize';
import { createUploader } from '../../middleware/upload';
import {
  createStudentSchema,
  listStudentsQuerySchema,
  resetPasswordSchema,
  updateStatusSchema,
  updateStudentSchema,
} from './students.schemas';
import { StudentService } from './students.service';

/**
 * Student management API.
 *  Teacher: full CRUD.   Student: read own profile (`/students/me`) and own avatar.
 */
export function createStudentsRouter(service: StudentService, maxUploadBytes: number): Router {
  const router = Router();
  const avatarUpload = createUploader(Math.min(maxUploadBytes, 5 * 1024 * 1024), 'images', 1);

  router.get('/me', async (req, res) => {
    sendOk(res, await service.getById(currentUser(req).userId));
  });

  router.get('/', teacherOnly, async (req, res) => {
    const { items, meta } = await service.list(listStudentsQuerySchema.parse(req.query));
    sendOk(res, items, 200, { ...meta });
  });

  router.get('/options', teacherOnly, async (_req, res) => {
    const students = await service.listAll();
    sendOk(res, students.map(StudentService.toSummary));
  });

  router.post('/', teacherOnly, async (req, res) => {
    sendCreated(res, await service.register(createStudentSchema.parse(req.body)));
  });

  router.get('/:id', (async (req, res) => {
    const id = resolveStudentScope(req, req.params.id)!;
    sendOk(res, await service.getById(id));
  }) as RequestHandler<{ id: string }>);

  router.patch('/:id', teacherOnly, async (req, res) => {
    sendOk(res, await service.update(String(req.params.id), updateStudentSchema.parse(req.body)));
  });

  router.patch('/:id/status', teacherOnly, async (req, res) => {
    const { status } = updateStatusSchema.parse(req.body);
    sendOk(res, await service.setStatus(String(req.params.id), status));
  });

  router.post('/:id/reset-password', teacherOnly, async (req, res) => {
    const { password } = resetPasswordSchema.parse(req.body ?? {});
    sendOk(res, await service.resetPassword(String(req.params.id), password));
  });

  router.post('/:id/avatar', avatarUpload.single('file'), async (req, res) => {
    const id = resolveStudentScope(req, String(req.params.id))!;
    if (!req.file) throw badRequest('No image uploaded (field name "file")');
    sendOk(res, await service.updateAvatar(id, req.file));
  });

  router.get('/:id/avatar', async (req, res) => {
    // Avatars are visible to the teacher and the student themself.
    const id = resolveStudentScope(req, String(req.params.id))!;
    const file = await service.getAvatar(id);
    setDownloadHeaders(res, file.name, file.mimeType, true);
    res.setHeader('Cache-Control', 'private, max-age=300');
    file.stream.pipe(res);
  });

  return router;
}
