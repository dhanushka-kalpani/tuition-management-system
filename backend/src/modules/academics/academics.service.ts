import { badRequest, notFound } from '../../common/errors';
import type { EventBus } from '../../common/events';
import { average, inDateRange, newId, nowIso, sortByAsc, sortByDesc } from '../../common/utils';
import type { Repository } from '../../storage/storage.types';
import type { SettingsService } from '../settings/settings.service';
import type { StudentDirectory } from '../students/students.types';
import {
  examStatistics,
  gradeDistribution,
  gradeFor,
  lowPerformers,
  overallStandings,
  rankMarks,
  scorePercentage,
  studentPerformance,
} from './academics.calculations';
import type { CreateExamInput, ListExamsQuery, SaveMarksInput, UpdateExamInput } from './academics.schemas';
import type { Exam, Mark } from './academics.types';

/** Examinations, marks and performance analytics. */
export class AcademicService {
  constructor(
    private readonly exams: Repository<Exam>,
    private readonly marks: Repository<Mark>,
    private readonly students: StudentDirectory,
    private readonly settings: SettingsService,
    private readonly events: EventBus,
  ) {}

  // ------------------------------------------------------------------ exams

  async listExams(query: ListExamsQuery = {}): Promise<Exam[]> {
    const exams = await this.exams.findMany(
      (exam) => (!query.subject || exam.subject === query.subject) && inDateRange(exam.examDate, query.from, query.to),
    );
    return sortByDesc(exams, (exam) => exam.examDate);
  }

  /** Teacher list view: each exam with headline statistics. */
  async listExamsWithStats(query: ListExamsQuery = {}) {
    const [exams, marks, { passMark }] = await Promise.all([this.listExams(query), this.marks.findAll(), this.settings.get()]);
    return exams.map((exam) => ({ ...exam, statistics: examStatistics(exam, marks.filter((m) => m.examId === exam.id), passMark) }));
  }

  /** Student list view: every exam the student has a mark for, with their own result. */
  async listExamsForStudent(studentId: string) {
    const [exams, ownMarks] = await Promise.all([this.listExams(), this.marks.findMany((m) => m.studentId === studentId)]);
    const markByExam = new Map(ownMarks.map((mark) => [mark.examId, mark]));
    return exams
      .filter((exam) => markByExam.has(exam.id))
      .map((exam) => {
        const mark = markByExam.get(exam.id)!;
        const percent = mark.score === null ? null : scorePercentage(mark.score, exam.maxMarks);
        return { ...exam, score: mark.score, remarks: mark.remarks, percentage: percent, grade: percent === null ? null : gradeFor(percent) };
      });
  }

  async getExam(id: string): Promise<Exam> {
    const exam = await this.exams.findById(id);
    if (!exam) throw notFound('Exam');
    return exam;
  }

  async subjects(): Promise<string[]> {
    return [...new Set((await this.exams.findAll()).map((exam) => exam.subject))].sort();
  }

  async createExam(input: CreateExamInput): Promise<Exam> {
    const now = nowIso();
    return this.exams.insert({ ...input, id: newId(), createdAt: now, updatedAt: now });
  }

  async updateExam(id: string, input: UpdateExamInput): Promise<Exam> {
    const exam = await this.getExam(id);
    if (input.maxMarks !== undefined && input.maxMarks < exam.maxMarks) {
      const highest = Math.max(0, ...(await this.marks.findMany((m) => m.examId === id)).map((m) => m.score ?? 0));
      if (highest > input.maxMarks) throw badRequest(`Maximum marks cannot be below an existing score (${highest})`);
    }
    return this.exams.update(id, { ...input, updatedAt: nowIso() });
  }

  async deleteExam(id: string): Promise<void> {
    await this.getExam(id);
    await this.marks.deleteMany((mark) => mark.examId === id);
    await this.exams.delete(id);
  }

  // ------------------------------------------------------------------ marks

  /**
   * Upserts marks for an exam in a single write and notifies students whose
   * result was added or changed.
   */
  async saveMarks(examId: string, input: SaveMarksInput): Promise<Mark[]> {
    const exam = await this.getExam(examId);
    const knownStudents = new Set((await this.students.listAll()).map((s) => s.id));
    for (const entry of input.entries) {
      if (!knownStudents.has(entry.studentId)) throw badRequest(`Unknown student: ${entry.studentId}`);
      if (entry.score !== null && entry.score > exam.maxMarks) {
        throw badRequest(`Score ${entry.score} exceeds the maximum of ${exam.maxMarks}`);
      }
    }

    const existing = await this.marks.findMany((mark) => mark.examId === examId);
    const existingByStudent = new Map(existing.map((mark) => [mark.studentId, mark]));
    const now = nowIso();
    const changedStudents: string[] = [];
    const toInsert: Mark[] = [];
    const toUpdate = new Map<string, Mark>();

    for (const entry of input.entries) {
      const current = existingByStudent.get(entry.studentId);
      if (!current) {
        toInsert.push({ id: newId(), examId, studentId: entry.studentId, score: entry.score, remarks: entry.remarks, createdAt: now, updatedAt: now });
        if (entry.score !== null) changedStudents.push(entry.studentId);
      } else if (current.score !== entry.score || current.remarks !== entry.remarks) {
        toUpdate.set(current.id, { ...current, score: entry.score, remarks: entry.remarks, updatedAt: now });
        if (current.score !== entry.score && entry.score !== null) changedStudents.push(entry.studentId);
      }
    }

    if (toUpdate.size) await this.marks.updateMany((mark) => toUpdate.has(mark.id), (mark) => toUpdate.get(mark.id)!);
    if (toInsert.length) await this.marks.insertMany(toInsert);

    if (changedStudents.length) {
      this.events.emit('exam.results-published', { examId, title: exam.title, studentIds: changedStudents });
    }
    return this.marks.findMany((mark) => mark.examId === examId);
  }

  // ------------------------------------------------------------------ analytics

  /** Full results for one exam (teacher view): marks with names, ranks and statistics. */
  async examResults(examId: string) {
    const [exam, marks, students, { passMark }] = await Promise.all([
      this.getExam(examId),
      this.marks.findMany((mark) => mark.examId === examId),
      this.students.listAll(),
      this.settings.get(),
    ]);
    const ranks = new Map(rankMarks(marks, exam.maxMarks).map((r) => [r.studentId, r.rank]));
    const markByStudent = new Map(marks.map((mark) => [mark.studentId, mark]));

    // Include every active student (so marks can be entered) plus anyone who already has a mark.
    const rows = students
      .filter((student) => student.status === 'active' || markByStudent.has(student.id))
      .map((student) => {
        const mark = markByStudent.get(student.id);
        const percent = mark?.score == null ? null : scorePercentage(mark.score, exam.maxMarks);
        return {
          studentId: student.id,
          studentCode: student.studentCode,
          fullName: student.fullName,
          recorded: Boolean(mark),
          score: mark?.score ?? null,
          remarks: mark?.remarks,
          percentage: percent,
          grade: percent === null ? null : gradeFor(percent),
          rank: ranks.get(student.id) ?? null,
        };
      });

    return { exam, statistics: examStatistics(exam, marks, passMark), results: sortByAsc(rows, (r) => r.studentCode) };
  }

  /** Exam view for a student: own result plus anonymous class statistics. */
  async examResultForStudent(examId: string, studentId: string) {
    const { exam, statistics, results } = await this.examResults(examId);
    const own = results.find((row) => row.studentId === studentId && row.recorded);
    if (!own) throw notFound('Result');
    return { exam, statistics, result: own, rankedStudents: results.filter((r) => r.rank !== null).length };
  }

  async studentPerformance(studentId: string) {
    await this.students.getById(studentId);
    const [exams, marks] = await Promise.all([this.exams.findAll(), this.marks.findAll()]);
    const standings = overallStandings(exams, marks);
    const standing = standings.find((s) => s.studentId === studentId);
    return {
      ...studentPerformance(studentId, exams, marks),
      overallRank: standing?.rank ?? null,
      rankedStudents: standings.length,
    };
  }

  /** Class-wide analytics for the teacher dashboard and analytics page. */
  async classOverview(query: ListExamsQuery = {}) {
    const [exams, allMarks, students, { passMark }] = await Promise.all([
      this.listExams(query),
      this.marks.findAll(),
      this.students.listAll(),
      this.settings.get(),
    ]);
    const examIds = new Set(exams.map((exam) => exam.id));
    const marks = allMarks.filter((mark) => examIds.has(mark.examId));
    const names = new Map(students.map((s) => [s.id, { fullName: s.fullName, studentCode: s.studentCode }]));

    const examComparison = sortByAsc(exams, (e) => e.examDate).map((exam) => {
      const stats = examStatistics(exam, marks.filter((m) => m.examId === exam.id), passMark);
      return {
        examId: exam.id,
        title: exam.title,
        subject: exam.subject,
        examDate: exam.examDate,
        averagePercentage: stats.averagePercentage,
        highestPercentage: stats.highest === null ? null : scorePercentage(stats.highest, exam.maxMarks),
        lowestPercentage: stats.lowest === null ? null : scorePercentage(stats.lowest, exam.maxMarks),
        passRate: stats.passRate,
        attempted: stats.attempted,
      };
    });

    const maxByExam = new Map(exams.map((exam) => [exam.id, exam]));
    const allPercentages = marks
      .filter((mark) => mark.score !== null)
      .map((mark) => scorePercentage(mark.score as number, maxByExam.get(mark.examId)!.maxMarks));

    const subjects = [...new Set(exams.map((exam) => exam.subject))].map((subject) => {
      const subjectExamIds = new Set(exams.filter((e) => e.subject === subject).map((e) => e.id));
      const percentages = marks
        .filter((mark) => subjectExamIds.has(mark.examId) && mark.score !== null)
        .map((mark) => scorePercentage(mark.score as number, maxByExam.get(mark.examId)!.maxMarks));
      return { subject, averagePercentage: average(percentages), exams: subjectExamIds.size };
    });

    const standings = overallStandings(exams, marks).map((standing) => ({ ...standing, ...names.get(standing.studentId) }));

    return {
      totalExams: exams.length,
      overallAverage: average(allPercentages),
      passMark,
      examComparison,
      subjects,
      distribution: gradeDistribution(allPercentages),
      rankings: standings,
      topPerformers: standings.slice(0, 5),
      needsAttention: lowPerformers(standings, passMark),
    };
  }

  /** Marks for a set of students – used by reports. */
  marksForExams(examIds: Set<string>): Promise<Mark[]> {
    return this.marks.findMany((mark) => examIds.has(mark.examId));
  }
}
