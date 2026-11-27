/**
 * Format-neutral report model.
 *
 * Report builders gather data and produce a ReportDocument; renderers turn
 * it into PDF, Excel or CSV. Adding a new report never touches the
 * renderers, and adding a new format never touches the builders.
 */
export type CellValue = string | number | null;

export interface ReportColumn {
  key: string;
  label: string;
  /** Relative width used by the PDF renderer (default 1). */
  width?: number;
  align?: 'left' | 'right';
  /** Hint for Excel number formatting. */
  format?: 'number' | 'percent' | 'currency';
}

export interface ReportTable {
  title: string;
  columns: ReportColumn[];
  rows: Array<Record<string, CellValue>>;
  emptyMessage?: string;
}

export interface ReportChart {
  title: string;
  type: 'bar' | 'line';
  labels: string[];
  series: Array<{ name: string; values: number[] }>;
  /** Fixed y-axis maximum (e.g. 100 for percentages). */
  maxValue?: number;
  unit?: string;
}

export type ReportCategory = 'academic' | 'attendance' | 'financial';

export interface ReportDocument {
  title: string;
  subtitle?: string;
  className: string;
  generatedAt: string;
  category: ReportCategory;
  /** File name without extension. */
  fileBaseName: string;
  summary: Array<{ label: string; value: string }>;
  charts: ReportChart[];
  tables: ReportTable[];
}

export type ReportFormat = 'pdf' | 'xlsx' | 'csv';

export interface RenderedReport {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}
