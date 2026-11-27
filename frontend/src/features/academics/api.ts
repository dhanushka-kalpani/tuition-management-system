import { useQuery } from '@tanstack/react-query';
import { api } from '@/services/api-client';
import { queryKeys } from '@/services/query-keys';
import type { ClassOverview, ExamResults, ExamType, ExamWithStats, StudentExamResult, StudentPerformance } from '@/types/api';

/** API hooks for the academics feature. */

export interface ExamInput {
  title: string;
  subject: string;
  type: ExamType;
  examDate: string;
  maxMarks: number;
  description?: string;
}

export interface MarkEntry {
  studentId: string;
  score: number | null;
  remarks?: string;
}

export const useTeacherExams = (params: { subject?: string } = {}) =>
  useQuery({ queryKey: queryKeys.exams(params), queryFn: () => api.get<ExamWithStats[]>('/academics/exams', params) });

export const useStudentExams = () =>
  useQuery({ queryKey: queryKeys.exams({ scope: 'student' }), queryFn: () => api.get<StudentExamResult[]>('/academics/exams') });

export const useSubjects = () => useQuery({ queryKey: queryKeys.subjects, queryFn: () => api.get<string[]>('/academics/subjects') });

export const useExamResults = (id: string) =>
  useQuery({ queryKey: queryKeys.exam(id), queryFn: () => api.get<ExamResults>(`/academics/exams/${id}`), enabled: Boolean(id) });

export const useClassOverview = () =>
  useQuery({ queryKey: queryKeys.classOverview(), queryFn: () => api.get<ClassOverview>('/academics/overview') });

export const useStudentPerformance = (studentId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.studentPerformance(studentId ?? ''),
    queryFn: () => api.get<StudentPerformance>(`/academics/students/${studentId}/performance`),
    enabled: Boolean(studentId),
  });

export const EXAM_TYPES: Array<{ value: ExamType; label: string }> = [
  { value: 'exam', label: 'Exam' },
  { value: 'test', label: 'Test' },
  { value: 'quiz', label: 'Quiz' },
  { value: 'assessment', label: 'Assessment' },
];
