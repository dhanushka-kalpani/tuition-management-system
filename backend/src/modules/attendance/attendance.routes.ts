import { Router } from 'express';
import { resolveStudentScope, sendCreated, sendNoContent, sendOk } from '../../common/http';
import { teacherOnly } from '../../middleware/authorize';
import { createSessionSchema, dateRangeQuerySchema, saveRecordsSchema, updateSessionSchema } from './attendance.schemas';
import type { AttendanceService } from './attendance.service';

/**
 * Attendance API.
 *  Teacher: sessions, marking and class summary.
 *  Student: `/attendance/students/:id` for their own id only.
 */
export function createAttendanceRouter(service: AttendanceService): Router {
  const router = Router();

  router.get('/students/:studentId', async (req, res) => {
    const studentId = resolveStudentScope(req, String(req.params.studentId))!;
    sendOk(res, await service.studentAttendance(studentId, dateRangeQuerySchema.parse(req.query)));
  });

  router.use(teacherOnly);

  router.get('/sessions', async (req, res) => {
    sendOk(res, await service.listSessions(dateRangeQuerySchema.parse(req.query)));
  });

  router.post('/sessions', async (req, res) => {
    sendCreated(res, await service.createSession(createSessionSchema.parse(req.body)));
  });

  router.get('/sessions/:id', async (req, res) => {
    sendOk(res, await service.getSession(String(req.params.id)));
  });

  router.patch('/sessions/:id', async (req, res) => {
    sendOk(res, await service.updateSession(String(req.params.id), updateSessionSchema.parse(req.body)));
  });

  router.put('/sessions/:id/records', async (req, res) => {
    const { records } = saveRecordsSchema.parse(req.body);
    sendOk(res, await service.saveRecords(String(req.params.id), records));
  });

  router.delete('/sessions/:id/records/:studentId', async (req, res) => {
    sendOk(res, await service.removeRecord(String(req.params.id), String(req.params.studentId)));
  });

  router.delete('/sessions/:id', async (req, res) => {
    await service.deleteSession(String(req.params.id));
    sendNoContent(res);
  });

  router.get('/summary', async (req, res) => {
    sendOk(res, await service.summary(dateRangeQuerySchema.parse(req.query)));
  });

  return router;
}
