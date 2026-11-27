import PDFDocument from 'pdfkit';
import type { ReportChart, ReportDocument, ReportTable } from '../report.types';

type Doc = PDFKit.PDFDocument;

const COLORS = {
  primary: '#4F46E5',
  primaryLight: '#EEF2FF',
  text: '#111827',
  muted: '#6B7280',
  border: '#E5E7EB',
  zebra: '#F9FAFB',
  series: ['#4F46E5', '#14B8A6', '#F59E0B', '#EF4444'],
};
const MARGIN = 40;

/**
 * PDF export built with PDFKit: header band, summary cards, vector charts
 * (bar/line, drawn directly so no image libraries are needed) and paginated
 * tables with repeating headers.
 */
export function renderPdf(report: ReportDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: MARGIN, bufferPages: true, info: { Title: report.title, Author: report.className } });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    drawHeader(doc, report);
    drawSummary(doc, report.summary);
    report.charts.forEach((chart) => drawChart(doc, chart));
    report.tables.forEach((table) => drawTable(doc, table));
    drawFooters(doc, report);
    doc.end();
  });
}

const contentWidth = (doc: Doc) => doc.page.width - MARGIN * 2;

function ensureSpace(doc: Doc, height: number): void {
  if (doc.y + height > doc.page.height - MARGIN - 20) doc.addPage();
}

function drawHeader(doc: Doc, report: ReportDocument): void {
  doc.rect(0, 0, doc.page.width, 86).fill(COLORS.primary);
  doc.fillColor('#FFFFFF').font('Helvetica').fontSize(10).text(report.className.toUpperCase(), MARGIN, 22, { characterSpacing: 1 });
  doc.font('Helvetica-Bold').fontSize(20).text(report.title, MARGIN, 38, { width: contentWidth(doc) });
  doc.y = 100;
  if (report.subtitle) {
    doc.fillColor(COLORS.muted).font('Helvetica').fontSize(11).text(report.subtitle, MARGIN, doc.y);
  }
  doc.fillColor(COLORS.muted).fontSize(9).text(`Generated ${new Date(report.generatedAt).toLocaleString('en-GB', { timeZone: 'UTC' })} UTC`, MARGIN);
  doc.moveDown(1);
}

function drawSummary(doc: Doc, items: ReportDocument['summary']): void {
  if (items.length === 0) return;
  const columns = 3;
  const gap = 10;
  const width = (contentWidth(doc) - gap * (columns - 1)) / columns;
  const height = 46;

  for (let i = 0; i < items.length; i += columns) {
    ensureSpace(doc, height + gap);
    const top = doc.y;
    items.slice(i, i + columns).forEach((item, index) => {
      const left = MARGIN + index * (width + gap);
      doc.roundedRect(left, top, width, height, 6).fill(COLORS.primaryLight);
      doc.fillColor(COLORS.muted).font('Helvetica').fontSize(8).text(item.label.toUpperCase(), left + 10, top + 9, { width: width - 20, height: 10, ellipsis: true });
      // Long values (e.g. exam names) get a smaller font, then are truncated to one line.
      doc.fillColor(COLORS.text).font('Helvetica-Bold').fontSize(item.value.length > 18 ? 11 : 14);
      doc.text(item.value, left + 10, top + 23, { width: width - 20, height: 16, ellipsis: true });
    });
    doc.y = top + height + gap;
  }
  doc.moveDown(0.5);
}

function drawChart(doc: Doc, chart: ReportChart): void {
  if (chart.labels.length === 0) return;
  const height = 190;
  ensureSpace(doc, height + 40);
  doc.fillColor(COLORS.text).font('Helvetica-Bold').fontSize(12).text(chart.title, MARGIN, doc.y);
  doc.moveDown(0.4);

  const top = doc.y;
  const axisLeft = MARGIN + 30;
  const plotWidth = contentWidth(doc) - 30;
  const plotHeight = height - 50;
  const allValues = chart.series.flatMap((s) => s.values);
  const max = chart.maxValue ?? niceMax(Math.max(1, ...allValues));

  // Grid lines and y-axis labels
  doc.font('Helvetica').fontSize(7);
  for (let step = 0; step <= 4; step++) {
    const y = top + plotHeight - (plotHeight * step) / 4;
    doc.strokeColor(COLORS.border).lineWidth(0.5).moveTo(axisLeft, y).lineTo(axisLeft + plotWidth, y).stroke();
    doc.fillColor(COLORS.muted).text(formatAxis((max * step) / 4), MARGIN - 4, y - 3, { width: 30, align: 'right' });
  }

  const slot = plotWidth / chart.labels.length;
  if (chart.type === 'bar') {
    const barWidth = Math.min(28, (slot * 0.7) / chart.series.length);
    chart.series.forEach((series, seriesIndex) => {
      series.values.forEach((value, index) => {
        const barHeight = (Math.max(0, value) / max) * plotHeight;
        const x = axisLeft + index * slot + (slot - barWidth * chart.series.length) / 2 + seriesIndex * barWidth;
        doc.rect(x, top + plotHeight - barHeight, barWidth - 2, barHeight).fill(COLORS.series[seriesIndex % COLORS.series.length]);
      });
    });
  } else {
    chart.series.forEach((series, seriesIndex) => {
      const color = COLORS.series[seriesIndex % COLORS.series.length];
      const points = series.values.map((value, index) => ({
        x: axisLeft + index * slot + slot / 2,
        y: top + plotHeight - (Math.max(0, value) / max) * plotHeight,
      }));
      doc.strokeColor(color).lineWidth(1.5);
      points.forEach((point, index) => (index === 0 ? doc.moveTo(point.x, point.y) : doc.lineTo(point.x, point.y)));
      doc.stroke();
      points.forEach((point) => doc.circle(point.x, point.y, 2.2).fill(color));
    });
  }

  // X-axis labels (thinned out when crowded)
  const every = Math.ceil(chart.labels.length / 12);
  doc.fillColor(COLORS.muted).fontSize(7);
  chart.labels.forEach((label, index) => {
    if (index % every !== 0) return;
    doc.text(truncate(label, 14), axisLeft + index * slot, top + plotHeight + 4, { width: slot * every, align: 'center', lineBreak: false });
  });

  // Legend
  let legendX = axisLeft;
  const legendY = top + plotHeight + 20;
  chart.series.forEach((series, index) => {
    doc.rect(legendX, legendY, 8, 8).fill(COLORS.series[index % COLORS.series.length]);
    doc.fillColor(COLORS.text).fontSize(8).text(series.name, legendX + 12, legendY, { lineBreak: false });
    legendX += 24 + doc.widthOfString(series.name);
  });

  doc.y = legendY + 22;
}

function drawTable(doc: Doc, table: ReportTable): void {
  ensureSpace(doc, 70);
  doc.fillColor(COLORS.text).font('Helvetica-Bold').fontSize(12).text(table.title, MARGIN, doc.y);
  doc.moveDown(0.4);

  const totalWeight = table.columns.reduce((sum, c) => sum + (c.width ?? 1), 0);
  const widths = table.columns.map((c) => ((c.width ?? 1) / totalWeight) * contentWidth(doc));
  const rowHeight = 18;

  const drawHeaderRow = () => {
    const top = doc.y;
    doc.rect(MARGIN, top, contentWidth(doc), rowHeight).fill(COLORS.primary);
    let x = MARGIN;
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF');
    table.columns.forEach((column, i) => {
      doc.text(column.label, x + 4, top + 5, { width: widths[i] - 8, height: 10, align: column.align ?? 'left', ellipsis: true });
      x += widths[i];
    });
    doc.y = top + rowHeight;
  };

  if (table.rows.length === 0) {
    doc.font('Helvetica-Oblique').fontSize(9).fillColor(COLORS.muted).text(table.emptyMessage ?? 'No data for the selected filters.', MARGIN);
    doc.moveDown(1);
    return;
  }

  drawHeaderRow();
  table.rows.forEach((row, rowIndex) => {
    if (doc.y + rowHeight > doc.page.height - MARGIN - 20) {
      doc.addPage();
      drawHeaderRow();
    }
    const top = doc.y;
    if (rowIndex % 2 === 1) doc.rect(MARGIN, top, contentWidth(doc), rowHeight).fill(COLORS.zebra);
    let x = MARGIN;
    doc.font('Helvetica').fontSize(8).fillColor(COLORS.text);
    table.columns.forEach((column, i) => {
      const value = row[column.key];
      doc.text(value === null || value === undefined ? '—' : String(value), x + 4, top + 5, {
        width: widths[i] - 8,
        height: 10,
        align: column.align ?? 'left',
        ellipsis: true,
      });
      x += widths[i];
    });
    doc.y = top + rowHeight;
  });
  doc.moveDown(1);
}

function drawFooters(doc: Doc, report: ReportDocument): void {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const y = doc.page.height - MARGIN + 10;
    doc.font('Helvetica').fontSize(8).fillColor(COLORS.muted);
    doc.text(report.title, MARGIN, y, { lineBreak: false, height: 10 });
    doc.text(`Page ${i + 1} of ${range.count}`, MARGIN, y, { width: contentWidth(doc), align: 'right', lineBreak: false, height: 10 });
  }
}

function niceMax(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(value));
  return Math.ceil(value / magnitude) * magnitude;
}

const formatAxis = (value: number) => (value >= 1000 ? `${Math.round(value / 100) / 10}k` : String(Math.round(value * 10) / 10));
const truncate = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
