import ExcelJS from 'exceljs';
import type { ReportColumn, ReportDocument } from '../report.types';

const HEADER_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };
const HEADER_FONT: Partial<ExcelJS.Font> = { bold: true, color: { argb: 'FFFFFFFF' } };

const numberFormat = (column: ReportColumn): string | undefined =>
  ({ number: '#,##0.##', percent: '0.0"%"', currency: '#,##0.00' } as const)[column.format ?? ('' as never)];

/** Sheet names: max 31 chars, no []:*?/\ and unique within the workbook. */
function sheetName(title: string, used: Set<string>): string {
  const base = title.replace(/[[\]:*?/\\]/g, ' ').slice(0, 28).trim() || 'Sheet';
  let name = base;
  for (let i = 2; used.has(name); i++) name = `${base.slice(0, 26)} ${i}`;
  used.add(name);
  return name;
}

/**
 * Excel export: a "Summary" sheet with key figures and chart data, plus one
 * formatted sheet per table (frozen header row, auto-filter, number formats).
 */
export async function renderExcel(report: ReportDocument): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = report.className;
  workbook.created = new Date(report.generatedAt);
  const used = new Set<string>();

  const summary = workbook.addWorksheet(sheetName('Summary', used));
  summary.columns = [{ width: 34 }, { width: 22 }, { width: 18 }, { width: 18 }];
  summary.addRow([report.title]).font = { bold: true, size: 16 };
  if (report.subtitle) summary.addRow([report.subtitle]).font = { italic: true };
  summary.addRow([`${report.className} • Generated ${new Date(report.generatedAt).toLocaleString('en-GB')}`]);
  summary.addRow([]);
  for (const item of report.summary) {
    const row = summary.addRow([item.label, item.value]);
    row.getCell(1).font = { bold: true };
  }

  for (const chart of report.charts) {
    summary.addRow([]);
    summary.addRow([chart.title]).font = { bold: true, size: 12 };
    const header = summary.addRow(['', ...chart.series.map((s) => s.name)]);
    header.eachCell((cell) => Object.assign(cell, { fill: HEADER_FILL, font: HEADER_FONT }));
    chart.labels.forEach((label, index) => summary.addRow([label, ...chart.series.map((s) => s.values[index] ?? null)]));
  }

  for (const table of report.tables) {
    const sheet = workbook.addWorksheet(sheetName(table.title, used));
    sheet.columns = table.columns.map((column) => ({
      header: column.label,
      key: column.key,
      width: Math.max(12, Math.min(48, column.label.length + 6, (column.width ?? 1) * 14)),
      style: { numFmt: numberFormat(column), alignment: { horizontal: column.align ?? 'left' } },
    }));
    const headerRow = sheet.getRow(1);
    headerRow.eachCell((cell) => Object.assign(cell, { fill: HEADER_FILL, font: HEADER_FONT }));
    table.rows.forEach((row) => sheet.addRow(row));
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    if (table.rows.length) sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: table.columns.length } };
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
