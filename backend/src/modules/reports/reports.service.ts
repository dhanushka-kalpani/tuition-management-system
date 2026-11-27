import { forbidden } from '../../common/errors';
import type { Logger } from '../../common/logger';
import type { AuthUser } from '../../common/types';
import type { FileFolder, FileStore } from '../../storage/storage.types';
import { REPORT_TYPES, type ReportBuilder, type ReportFilters, type ReportType } from './report-builders';
import type { RenderedReport, ReportDocument, ReportFormat } from './report.types';
import { renderCsv } from './renderers/csv.renderer';
import { renderExcel } from './renderers/excel.renderer';
import { renderPdf } from './renderers/pdf.renderer';

const MIME_TYPES: Record<ReportFormat, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv; charset=utf-8',
};

const ARCHIVE_FOLDERS: Record<ReportDocument['category'], FileFolder> = {
  academic: 'reports/academic',
  attendance: 'reports/attendance',
  financial: 'reports/financial',
};

/**
 * Generates downloadable reports and enforces who may generate what:
 * students may only produce reports about themselves.
 */
export class ReportService {
  constructor(
    private readonly builder: ReportBuilder,
    private readonly files: FileStore,
    private readonly logger: Logger,
  ) {}

  catalog(user: AuthUser) {
    return Object.entries(REPORT_TYPES)
      .filter(([, meta]) => user.role === 'teacher' || meta.studentAccess)
      .map(([type, meta]) => ({ type, label: meta.label, category: meta.category }));
  }

  async generate(
    user: AuthUser,
    type: ReportType,
    format: ReportFormat,
    filters: ReportFilters,
    archive: boolean,
  ): Promise<RenderedReport & { archivedFileId?: string }> {
    const scopedFilters = this.applyAccessRules(user, type, filters);
    const document = await this.builder.build(type, scopedFilters);
    const rendered = await this.render(document, format);

    let archivedFileId: string | undefined;
    if (archive && user.role === 'teacher') {
      try {
        const stored = await this.files.save({
          folder: ARCHIVE_FOLDERS[document.category],
          name: rendered.fileName,
          mimeType: rendered.mimeType,
          data: rendered.buffer,
        });
        archivedFileId = stored.fileId;
      } catch (error) {
        // Archiving is a convenience; never fail the download because of it.
        this.logger.warn('Report archiving failed', { error: (error as Error).message });
      }
    }
    return { ...rendered, archivedFileId };
  }

  private applyAccessRules(user: AuthUser, type: ReportType, filters: ReportFilters): ReportFilters {
    if (user.role === 'teacher') return filters;
    if (!REPORT_TYPES[type].studentAccess) throw forbidden('This report is only available to the teacher');
    if (filters.studentId && filters.studentId !== user.userId) throw forbidden('Students can only access their own reports');
    return { ...filters, studentId: user.userId };
  }

  private async render(document: ReportDocument, format: ReportFormat): Promise<RenderedReport> {
    const date = document.generatedAt.slice(0, 10);
    const fileName = `${document.fileBaseName}-${date}.${format}`;
    const buffer =
      format === 'pdf' ? await renderPdf(document) : format === 'xlsx' ? await renderExcel(document) : renderCsv(document);
    return { buffer, fileName, mimeType: MIME_TYPES[format] };
  }
}
