import { Router, type Request, type Response } from 'express';
import { currentUser, resolveStudentScope, sendCreated, sendNoContent, sendOk, setDownloadHeaders } from '../../common/http';
import { studentOnly, teacherOnly } from '../../middleware/authorize';
import { createUploader } from '../../middleware/upload';
import type { FileContent } from '../../storage/storage.types';
import { createAssignmentSchema, evaluateSchema, submitSchema, updateAssignmentSchema } from './assignments.schemas';
import type { AssignmentService } from './assignments.service';

const uploadedFiles = (req: Request) => (Array.isArray(req.files) ? req.files : []);

function streamFile(res: Response, file: FileContent) {
  setDownloadHeaders(res, file.name, file.mimeType);
  if (file.size) res.setHeader('Content-Length', String(file.size));
  file.stream.pipe(res);
}

/**
 * Assignments API. Multipart uploads use the field name `files` (up to 5).
 *  Teacher: create/update/delete, view and evaluate submissions.
 *  Student: view assigned work, submit, see marks and feedback.
 */
export function createAssignmentsRouter(service: AssignmentService, maxUploadBytes: number): Router {
  const router = Router();
  const upload = createUploader(maxUploadBytes, 'documents', 5);

  router.get('/', async (req, res) => {
    const user = currentUser(req);
    sendOk(res, user.role === 'teacher' ? await service.listForTeacher() : await service.listForStudent(user.userId));
  });

  router.get('/students/:studentId/history', async (req, res) => {
    const studentId = resolveStudentScope(req, String(req.params.studentId))!;
    sendOk(res, await service.studentHistory(studentId));
  });

  router.post('/', teacherOnly, upload.array('files', 5), async (req, res) => {
    sendCreated(res, await service.create(createAssignmentSchema.parse(req.body), uploadedFiles(req)));
  });

  router.get('/:id', async (req, res) => {
    sendOk(res, await service.getForUser(currentUser(req), String(req.params.id)));
  });

  router.patch('/:id', teacherOnly, upload.array('files', 5), async (req, res) => {
    sendOk(res, await service.update(String(req.params.id), updateAssignmentSchema.parse(req.body), uploadedFiles(req)));
  });

  router.delete('/:id', teacherOnly, async (req, res) => {
    await service.remove(String(req.params.id));
    sendNoContent(res);
  });

  router.get('/:id/submissions', teacherOnly, async (req, res) => {
    sendOk(res, await service.submissionsOverview(String(req.params.id)));
  });

  router.post('/:id/submissions', studentOnly, upload.array('files', 5), async (req, res) => {
    const { comment } = submitSchema.parse(req.body ?? {});
    sendCreated(res, await service.submit(currentUser(req), String(req.params.id), uploadedFiles(req), comment));
  });

  router.put('/:id/submissions/:submissionId/evaluation', teacherOnly, async (req, res) => {
    sendOk(res, await service.evaluate(String(req.params.id), String(req.params.submissionId), evaluateSchema.parse(req.body)));
  });

  router.get('/:id/attachments/:fileId', async (req, res) => {
    streamFile(res, await service.attachment(currentUser(req), String(req.params.id), String(req.params.fileId)));
  });

  router.get('/:id/submissions/:submissionId/files/:fileId', async (req, res) => {
    const file = await service.submissionFile(
      currentUser(req),
      String(req.params.id),
      String(req.params.submissionId),
      String(req.params.fileId),
    );
    streamFile(res, file);
  });

  return router;
}
