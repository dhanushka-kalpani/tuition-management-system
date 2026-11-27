import { Router } from 'express';
import { z } from 'zod';
import { resolveStudentScope, sendCreated, sendNoContent, sendOk } from '../../common/http';
import { teacherOnly } from '../../middleware/authorize';
import {
  chargeQuerySchema,
  createChargeSchema,
  feePlanSchema,
  generateChargesSchema,
  paymentQuerySchema,
  recordPaymentSchema,
  updateChargeSchema,
  updatePaymentSchema,
} from './payments.schemas';
import type { PaymentService } from './payments.service';

const rangeQuery = z.object({ from: z.string().optional(), to: z.string().optional() });

/**
 * Payments API.
 *  Teacher: fee plans, charges, payment records and financial summary.
 *  Student: read-only statement of their own account.
 */
export function createPaymentsRouter(service: PaymentService): Router {
  const router = Router();

  router.get('/students/:studentId/account', async (req, res) => {
    const studentId = resolveStudentScope(req, String(req.params.studentId))!;
    sendOk(res, await service.studentAccount(studentId));
  });

  router.use(teacherOnly);

  router.get('/summary', async (req, res) => sendOk(res, await service.summary(rangeQuery.parse(req.query))));

  router.get('/fee-plans', async (_req, res) => sendOk(res, await service.listFeePlans()));
  router.post('/fee-plans', async (req, res) => sendCreated(res, await service.createFeePlan(feePlanSchema.parse(req.body))));
  router.patch('/fee-plans/:id', async (req, res) => {
    sendOk(res, await service.updateFeePlan(String(req.params.id), feePlanSchema.partial().parse(req.body)));
  });
  router.delete('/fee-plans/:id', async (req, res) => {
    await service.deleteFeePlan(String(req.params.id));
    sendNoContent(res);
  });

  router.get('/charges', async (req, res) => sendOk(res, await service.listCharges(chargeQuerySchema.parse(req.query))));
  router.post('/charges', async (req, res) => sendCreated(res, await service.createCharge(createChargeSchema.parse(req.body))));
  router.post('/charges/generate', async (req, res) => {
    sendCreated(res, await service.generateCharges(generateChargesSchema.parse(req.body)));
  });
  router.patch('/charges/:id', async (req, res) => {
    sendOk(res, await service.updateCharge(String(req.params.id), updateChargeSchema.parse(req.body)));
  });
  router.delete('/charges/:id', async (req, res) => {
    await service.deleteCharge(String(req.params.id));
    sendNoContent(res);
  });

  router.get('/records', async (req, res) => sendOk(res, await service.listPayments(paymentQuerySchema.parse(req.query))));
  router.post('/records', async (req, res) => sendCreated(res, await service.recordPayment(recordPaymentSchema.parse(req.body))));
  router.patch('/records/:id', async (req, res) => {
    sendOk(res, await service.updatePayment(String(req.params.id), updatePaymentSchema.parse(req.body)));
  });
  router.delete('/records/:id', async (req, res) => {
    await service.deletePayment(String(req.params.id));
    sendNoContent(res);
  });

  return router;
}
