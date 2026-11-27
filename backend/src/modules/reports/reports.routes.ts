import { Router } from 'express';
import { z } from 'zod';
import { currentUser, sendOk, setDownloadHeaders } from '../../common/http';
import { REPORT_TYPES, type ReportType } from './report-builders';
import type { ReportService } from './reports.service';

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

const reportQuerySchema = z.object({
  format: z.enum(['pdf', 'xlsx', 'csv']).default('pdf'),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  studentId: z.string().optional(),
  examId: z.string().optional(),
  month: z.string().regex(/^\d{4}-\d{2}$/, 'Expected YYYY-MM').optional(),
  /** Teacher only: also save a copy to the Reports folder in storage. */
  archive: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
});

const reportTypeSchema = z.enum(Object.keys(REPORT_TYPES) as [ReportType, ...ReportType[]]);

/**
 * Reports API.
 *   GET /reports                      – report types available to the caller
 *   GET /reports/:type?format=pdf|xlsx|csv&from&to&studentId&examId&month&archive
 */
export function createReportsRouter(service: ReportService): Router {
  const router = Router();

  router.get('/', (req, res) => sendOk(res, service.catalog(currentUser(req))));

  router.get('/:type', async (req, res) => {
    const type = reportTypeSchema.parse(req.params.type);
    const { format, archive, ...filters } = reportQuerySchema.parse(req.query);
    const report = await service.generate(currentUser(req), type, format, filters, archive);
    setDownloadHeaders(res, report.fileName, report.mimeType);
    res.setHeader('Content-Length', String(report.buffer.length));
    if (report.archivedFileId) res.setHeader('X-Archived-File-Id', report.archivedFileId);
    res.end(report.buffer);
  });

  return router;
}
