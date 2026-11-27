import type { CellValue, ReportDocument } from '../report.types';

const escapeCell = (value: CellValue): string => {
  if (value === null || value === undefined) return '';
  const text = String(value);
  // Prevent CSV/formula injection when the file is opened in a spreadsheet.
  const safe = /^[=+\-@\t\r]/.test(text) && typeof value !== 'number' ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/**
 * CSV export. A single-table report produces a plain CSV; multi-table reports
 * include a title row before each table separated by blank lines.
 * A UTF-8 BOM is added so Excel detects the encoding correctly.
 */
export function renderCsv(report: ReportDocument): Buffer {
  const lines: string[] = [];
  const multiple = report.tables.length > 1;

  report.tables.forEach((table, index) => {
    if (multiple) {
      if (index > 0) lines.push('');
      lines.push(escapeCell(table.title));
    }
    lines.push(table.columns.map((c) => escapeCell(c.label)).join(','));
    for (const row of table.rows) {
      lines.push(table.columns.map((c) => escapeCell(row[c.key] ?? null)).join(','));
    }
  });

  return Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');
}
