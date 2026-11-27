import { Router } from 'express';
import { currentUser, resolveStudentScope, sendCreated, sendNoContent, sendOk } from '../../common/http';
import { teacherOnly } from '../../middleware/authorize';
import { createExamSchema, listExamsQuerySchema, saveMarksSchema, updateExamSchema } from './academics.schemas';
import type { AcademicService } from './academics.service';

/**
 * Academic API.
 *  Teacher: manage exams, enter marks, class analytics.
 *  Student: own results and progress only (enforced by resolveStudentScope).
 */
export function createAcademicsRouter(service: AcademicService): Router {
  const router = Router();

  router.get('/exams', async (req, res) => {
    const user = currentUser(req);
    if (user.role === 'student') return sendOk(res, await service.listExamsForStudent(user.userId));
    sendOk(res, await service.listExamsWithStats(listExamsQuerySchema.parse(req.query)));
  });

  router.get('/subjects', async (_req, res) => sendOk(res, await service.subjects()));

  router.post('/exams', teacherOnly, async (req, res) => {
    sendCreated(res, await service.createExam(createExamSchema.parse(req.body)));
  });

  router.get('/exams/:id', async (req, res) => {
    const user = currentUser(req);
    const examId = String(req.params.id);
    if (user.role === 'student') return sendOk(res, await service.examResultForStudent(examId, user.userId));
    sendOk(res, await service.examResults(examId));
  });

  router.patch('/exams/:id', teacherOnly, async (req, res) => {
    sendOk(res, await service.updateExam(String(req.params.id), updateExamSchema.parse(req.body)));
  });

  router.delete('/exams/:id', teacherOnly, async (req, res) => {
    await service.deleteExam(String(req.params.id));
    sendNoContent(res);
  });

  router.put('/exams/:id/marks', teacherOnly, async (req, res) => {
    sendOk(res, await service.saveMarks(String(req.params.id), saveMarksSchema.parse(req.body)));
  });

  router.get('/overview', teacherOnly, async (req, res) => {
    sendOk(res, await service.classOverview(listExamsQuerySchema.parse(req.query)));
  });

  router.get('/students/:studentId/performance', async (req, res) => {
    const studentId = resolveStudentScope(req, String(req.params.studentId))!;
    sendOk(res, await service.studentPerformance(studentId));
  });

  return router;
}
