import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router, type Express } from 'express';
import helmet from 'helmet';
import { sendOk } from './common/http';
import type { Container } from './container';
import { createErrorHandler, notFoundHandler } from './middleware/error-handler';
import { createSystemRouter } from './modules/system/system.routes';

/**
 * Builds the Express application from a container.
 * Kept free of side effects (no listening, no jobs) so tests can create
 * as many isolated apps as they need.
 */
export function createApp(container: Container): Express {
  const { config, logger, storage, modules } = container;
  const app = express();

  app.set('trust proxy', 1); // behind Render/Vercel proxies: needed for secure cookies and rate limiting
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(cors({ origin: config.corsOrigins, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());

  const api = Router();
  api.get('/health', async (_req, res) => {
    // Public endpoint: report only whether storage is reachable, never its location.
    const storageStatus = await storage.status().catch(() => null);
    sendOk(res, { status: 'ok', time: new Date().toISOString(), storage: { driver: config.storage.driver, connected: Boolean(storageStatus?.connected) } });
  });

  // Public authentication endpoints (the auth router guards its own private routes).
  api.use('/auth', modules.auth.router);

  // Everything below requires a valid session.
  const protectedApi = Router();
  protectedApi.use(modules.auth.authenticate);
  protectedApi.use('/settings', modules.settings.router);
  protectedApi.use('/students', modules.students.router);
  protectedApi.use('/academics', modules.academics.router);
  protectedApi.use('/attendance', modules.attendance.router);
  protectedApi.use('/resources', modules.resources.router);
  protectedApi.use('/assignments', modules.assignments.router);
  protectedApi.use('/scheduling', modules.scheduling.router);
  protectedApi.use('/payments', modules.payments.router);
  protectedApi.use('/messages', modules.messaging.router);
  protectedApi.use('/reports', modules.reports.router);
  protectedApi.use('/notifications', modules.notifications.router);
  protectedApi.use('/dashboard', modules.dashboard.router);
  protectedApi.use('/system', createSystemRouter(storage));
  api.use(protectedApi);

  app.use('/api', api);
  app.use('/api', notFoundHandler);
  app.use(createErrorHandler(logger, !config.isProduction));
  return app;
}
