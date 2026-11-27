import { formatCurrency, formatFileSize, formatPercent, humanise, initials } from '@/utils/format';
import { toFormData } from '@/services/api-client';

describe('format utilities', () => {
  it('formats percentages and handles missing values', () => {
    expect(formatPercent(66.666)).toBe('66.7%');
    expect(formatPercent(100)).toBe('100%');
    expect(formatPercent(null)).toBe('—');
  });

  it('formats currency with the configured code', () => {
    expect(formatCurrency(3500, 'USD')).toContain('3,500');
    expect(formatCurrency(3500, 'USD')).toMatch(/US\$|\$/);
  });

  it('formats file sizes', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(5 * 1024 * 1024)).toBe('5.0 MB');
  });

  it('builds initials and human labels', () => {
    expect(initials('Amaya Perera')).toBe('AP');
    expect(initials('  Kavindu  ')).toBe('K');
    expect(humanise('bank-transfer')).toBe('Bank transfer');
  });
});

describe('toFormData', () => {
  it('JSON-encodes arrays, skips empty values and appends files', () => {
    const file = new File(['x'], 'a.pdf', { type: 'application/pdf' });
    const form = toFormData({ title: 'Essay', studentIds: ['a', 'b'], description: undefined, maxMarks: 20 }, { files: [file] });
    expect(form.get('title')).toBe('Essay');
    expect(form.get('studentIds')).toBe('["a","b"]');
    expect(form.has('description')).toBe(false);
    expect(form.get('maxMarks')).toBe('20');
    expect((form.get('files') as File).name).toBe('a.pdf');
  });
});
