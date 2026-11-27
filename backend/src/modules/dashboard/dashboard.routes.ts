import { Router } from 'express';
import { currentUser, sendOk } from '../../common/http';
import { studentOnly, teacherOnly } from '../../middleware/authorize';
import type { DashboardService } from './dashboard.service';

export function createDashboardRouter(service: DashboardService): Router {
  const router = Router();
  router.get('/teacher', teacherOnly, async (_req, res) => sendOk(res, await service.teacher()));
  router.get('/student', studentOnly, async (req, res) => sendOk(res, await service.student(currentUser(req).userId)));
  return router;
}
