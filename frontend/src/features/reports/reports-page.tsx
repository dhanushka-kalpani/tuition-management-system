import { useQuery } from '@tanstack/react-query';
import { Download, FileText, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormField } from '@/components/form-field';
import { PageHeader } from '@/components/page-header';
import { ErrorState, PageSkeleton } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/auth-context';
import { errorMessage } from '@/hooks/use-api-mutation';
import { useStudentOptions } from '@/hooks/use-student-options';
import { api, downloadFile } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { Exam, ReportCatalogEntry, ReportType } from '@/types/api';
import { cn } from '@/utils/cn';
import { formatDate } from '@/utils/format';
import { CATEGORY_LABELS, REPORT_META } from './report-meta';

type Format = 'pdf' | 'xlsx' | 'csv';
const FORMATS: Array<{ value: Format; label: string }> = [
  { value: 'pdf', label: 'PDF' },
  { value: 'xlsx', label: 'Excel' },
  { value: 'csv', label: 'CSV' },
];
const ANY_STUDENT = 'all';

const currentMonth = () => new Date().toISOString().slice(0, 7);

/**
 * Report generator for both roles. Students only see reports about themselves
 * (the backend scopes them automatically, so no student picker is shown).
 */
export default function ReportsPage() {
  const { user } = useAuth();
  const isTeacher = user?.role === 'teacher';
  const { data: catalog, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.reportCatalog,
    queryFn: () => api.get<ReportCatalogEntry[]>('/reports'),
  });
  const [selected, setSelected] = useState<ReportType | null>(null);

  if (isLoading) return <PageSkeleton stats={0} />;
  if (error || !catalog) return <ErrorState error={error} onRetry={refetch} />;

  const active = selected ?? catalog[0]?.type ?? null;
  const categories = (['academic', 'attendance', 'financial'] as const).filter((c) => catalog.some((r) => r.category === c));

  return (
    <>
      <PageHeader
        title="Reports"
        description={isTeacher ? 'Generate academic, attendance and financial reports as PDF, Excel or CSV.' : 'Download reports about your own progress, attendance and payments.'}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          {categories.map((category) => (
            <section key={category} className="space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{CATEGORY_LABELS[category]}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {catalog
                  .filter((r) => r.category === category)
                  .map((report) => {
                    const meta = REPORT_META[report.type];
                    const Icon = meta.icon;
                    const isActive = report.type === active;
                    return (
                      <button
                        key={report.type}
                        type="button"
                        onClick={() => setSelected(report.type)}
                        aria-pressed={isActive}
                        className={cn(
                          'flex gap-3 rounded-xl border bg-card p-4 text-left shadow-sm transition-all hover:border-primary/40 hover:shadow-md',
                          isActive && 'border-primary ring-2 ring-primary/20',
                        )}
                      >
                        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', isActive ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary')}>
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-medium">{report.label}</span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">{(!isTeacher && meta.studentDescription) || meta.description}</span>
                        </span>
                      </button>
                    );
                  })}
              </div>
            </section>
          ))}
        </div>

        {active && (
          <div className="lg:sticky lg:top-24 lg:self-start">
            <ReportForm key={active} type={active} entry={catalog.find((r) => r.type === active)!} isTeacher={isTeacher} />
          </div>
        )}
      </div>
    </>
  );
}

interface ReportFormProps {
  type: ReportType;
  entry: ReportCatalogEntry;
  isTeacher: boolean;
}

/** Filters + format for the selected report; remounted per report so filters reset. */
function ReportForm({ type, entry, isTeacher }: ReportFormProps) {
  const meta = REPORT_META[type];
  const filters = meta.filters;
  const [format, setFormat] = useState<Format>('pdf');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [studentId, setStudentId] = useState(isTeacher && filters.includes('studentOptional') ? ANY_STUDENT : '');
  const [examId, setExamId] = useState('');
  const [month, setMonth] = useState(currentMonth());
  const [archive, setArchive] = useState(true);
  const [generating, setGenerating] = useState(false);

  const needsStudent = isTeacher && filters.includes('student');
  const optionalStudent = isTeacher && filters.includes('studentOptional');
  const { data: students = [] } = useStudentOptions(needsStudent || optionalStudent);
  const { data: exams = [] } = useQuery({
    queryKey: queryKeys.exams(),
    queryFn: () => api.get<Exam[]>('/academics/exams'),
    enabled: filters.includes('exam'),
  });
  const individual = optionalStudent && studentId !== ANY_STUDENT;
  const missing = (needsStudent && !studentId) || (filters.includes('exam') && !examId) || (filters.includes('month') && !month);
  const rangeInvalid = Boolean(from && to && from > to);

  const generate = async () => {
    setGenerating(true);
    try {
      await downloadFile(
        `/reports/${type}`,
        {
          format,
          from: filters.includes('dateRange') ? from : undefined,
          to: filters.includes('dateRange') ? to : undefined,
          studentId: needsStudent || individual ? studentId : undefined,
          examId: filters.includes('exam') ? examId : undefined,
          month: filters.includes('month') ? month : undefined,
          archive: isTeacher ? archive : undefined,
        },
        `${type}.${format}`,
      );
      toast.success(`${entry.label} downloaded`, isTeacher && archive ? { description: 'A copy was also saved to storage.' } : undefined);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{entry.label}</CardTitle>
        <CardDescription>{(!isTeacher && meta.studentDescription) || meta.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {(needsStudent || optionalStudent) && (
          <FormField label="Student" htmlFor="report-student" required={needsStudent}>
            <Select value={studentId || undefined} onValueChange={setStudentId}>
              <SelectTrigger id="report-student">
                <SelectValue placeholder="Select a student" />
              </SelectTrigger>
              <SelectContent>
                {optionalStudent && <SelectItem value={ANY_STUDENT}>Whole class</SelectItem>}
                {students.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.fullName} · {s.studentCode}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        )}

        {filters.includes('exam') && (
          <FormField label="Examination" htmlFor="report-exam" required hint={exams.length === 0 ? 'No examinations yet.' : undefined}>
            <Select value={examId || undefined} onValueChange={setExamId} disabled={exams.length === 0}>
              <SelectTrigger id="report-exam">
                <SelectValue placeholder="Select an exam" />
              </SelectTrigger>
              <SelectContent>
                {exams.map((exam) => (
                  <SelectItem key={exam.id} value={exam.id}>
                    {exam.title} · {formatDate(exam.examDate)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        )}

        {filters.includes('dateRange') && !(type === 'payments' && (individual || !isTeacher)) && (
          <div className="grid grid-cols-2 gap-3">
            <FormField label="From" htmlFor="report-from" error={rangeInvalid ? 'Start is after end' : undefined}>
              <Input id="report-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </FormField>
            <FormField label="To" htmlFor="report-to">
              <Input id="report-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </FormField>
            <p className="col-span-2 -mt-1 text-xs text-muted-foreground">Leave empty to include all dates.</p>
          </div>
        )}

        {filters.includes('month') && (
          <FormField label="Month" htmlFor="report-month" required>
            <Input id="report-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} required />
          </FormField>
        )}

        <div className="space-y-1.5">
          <p className="text-sm font-medium">Format</p>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Report format">
            {FORMATS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={format === option.value}
                onClick={() => setFormat(option.value)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-all',
                  format === option.value && 'bg-card text-foreground shadow-sm',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {isTeacher && (
          <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
            <span>
              <span className="block text-sm font-medium">Save a copy to storage</span>
              <span className="block text-xs text-muted-foreground">Archived in the Reports folder (Google Drive in production).</span>
            </span>
            <Switch checked={archive} onCheckedChange={setArchive} />
          </label>
        )}

        <Button className="w-full" onClick={generate} disabled={generating || missing || rangeInvalid}>
          {generating ? <Loader2 className="animate-spin" /> : format === 'pdf' ? <FileText /> : <Download />}
          {generating ? 'Generating…' : 'Generate & download'}
        </Button>
      </CardContent>
    </Card>
  );
}
