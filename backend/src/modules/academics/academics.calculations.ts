import { average, percentage, round2, sortByAsc } from '../../common/utils';
import type { Exam, ExamStatistics, GradeBand, Mark, RankedMark } from './academics.types';

/**
 * Pure academic performance calculations.
 * No I/O here, which keeps the maths easy to unit test and reuse in reports.
 */

/** Grade bands commonly used in Sri Lankan and Commonwealth grading (percentage thresholds). */
const GRADE_BANDS: Array<Omit<GradeBand, 'count'>> = [
  { label: 'A (75-100)', min: 75 },
  { label: 'B (65-74)', min: 65 },
  { label: 'C (55-64)', min: 55 },
  { label: 'S (40-54)', min: 40 },
  { label: 'F (0-39)', min: 0 },
];

export const scorePercentage = (score: number, maxMarks: number): number => percentage(score, maxMarks);

export function gradeFor(percent: number): string {
  return GRADE_BANDS.find((band) => percent >= band.min)!.label.charAt(0);
}

export function gradeDistribution(percentages: number[]): GradeBand[] {
  return GRADE_BANDS.map((band, index) => {
    const upper = index === 0 ? Infinity : GRADE_BANDS[index - 1].min;
    return { ...band, count: percentages.filter((p) => p >= band.min && p < upper).length };
  });
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : round2((sorted[middle - 1] + sorted[middle]) / 2);
}

const attemptedScores = (marks: Mark[]): number[] =>
  marks.filter((mark) => mark.score !== null).map((mark) => mark.score as number);

export function examStatistics(exam: Exam, marks: Mark[], passMark: number): ExamStatistics {
  const scores = attemptedScores(marks);
  const percentages = scores.map((score) => scorePercentage(score, exam.maxMarks));
  const passCount = percentages.filter((p) => p >= passMark).length;
  return {
    examId: exam.id,
    attempted: scores.length,
    absent: marks.length - scores.length,
    average: average(scores),
    averagePercentage: average(percentages),
    highest: scores.length ? Math.max(...scores) : null,
    lowest: scores.length ? Math.min(...scores) : null,
    median: median(scores),
    passCount,
    passRate: percentage(passCount, scores.length),
    distribution: gradeDistribution(percentages),
  };
}

/**
 * Standard competition ranking ("1224"): equal scores share a rank and the
 * next rank skips accordingly. Absent students are not ranked.
 */
export function rankMarks(marks: Mark[], maxMarks: number): RankedMark[] {
  const attempted = marks
    .filter((mark) => mark.score !== null)
    .sort((a, b) => (b.score as number) - (a.score as number));

  return attempted.map((mark, index) => {
    const firstWithSameScore = attempted.findIndex((other) => other.score === mark.score);
    return {
      studentId: mark.studentId,
      score: mark.score as number,
      percentage: scorePercentage(mark.score as number, maxMarks),
      rank: (firstWithSameScore === -1 ? index : firstWithSameScore) + 1,
    };
  });
}

export interface ProgressPoint {
  examId: string;
  title: string;
  subject: string;
  examDate: string;
  score: number | null;
  maxMarks: number;
  percentage: number | null;
  classAverage: number;
  rank: number | null;
  rankedStudents: number;
  grade: string | null;
}

export interface StudentPerformance {
  overallAverage: number;
  examsTaken: number;
  progression: ProgressPoint[];
  subjects: Array<{ subject: string; average: number; exams: number }>;
  latest: ProgressPoint | null;
  previous: ProgressPoint | null;
  /** Change in percentage points between the latest and previous attempted exams. */
  improvement: number | null;
  best: ProgressPoint | null;
  averageRank: number | null;
}

/** Builds a student's performance history across all exams, ordered by date. */
export function studentPerformance(studentId: string, exams: Exam[], allMarks: Mark[]): StudentPerformance {
  const marksByExam = new Map<string, Mark[]>();
  for (const mark of allMarks) {
    const list = marksByExam.get(mark.examId) ?? [];
    list.push(mark);
    marksByExam.set(mark.examId, list);
  }

  const progression: ProgressPoint[] = [];
  for (const exam of sortByAsc(exams, (e) => e.examDate)) {
    const examMarks = marksByExam.get(exam.id) ?? [];
    const own = examMarks.find((mark) => mark.studentId === studentId);
    if (!own) continue; // the student wasn't enrolled/assessed for this exam
    const ranked = rankMarks(examMarks, exam.maxMarks);
    const ownRank = ranked.find((entry) => entry.studentId === studentId);
    const ownPercentage = own.score === null ? null : scorePercentage(own.score, exam.maxMarks);
    progression.push({
      examId: exam.id,
      title: exam.title,
      subject: exam.subject,
      examDate: exam.examDate,
      score: own.score,
      maxMarks: exam.maxMarks,
      percentage: ownPercentage,
      classAverage: average(ranked.map((entry) => entry.percentage)),
      rank: ownRank?.rank ?? null,
      rankedStudents: ranked.length,
      grade: ownPercentage === null ? null : gradeFor(ownPercentage),
    });
  }

  const attempted = progression.filter((point) => point.percentage !== null);
  const subjects = [...new Set(attempted.map((point) => point.subject))].map((subject) => {
    const points = attempted.filter((point) => point.subject === subject);
    return { subject, average: average(points.map((p) => p.percentage as number)), exams: points.length };
  });
  const latest = attempted.at(-1) ?? null;
  const previous = attempted.at(-2) ?? null;
  const best = attempted.reduce<ProgressPoint | null>(
    (top, point) => (!top || (point.percentage as number) > (top.percentage as number) ? point : top),
    null,
  );
  const ranks = attempted.map((point) => point.rank).filter((rank): rank is number => rank !== null);

  return {
    overallAverage: average(attempted.map((point) => point.percentage as number)),
    examsTaken: attempted.length,
    progression,
    subjects,
    latest,
    previous,
    improvement: latest && previous ? round2((latest.percentage as number) - (previous.percentage as number)) : null,
    best,
    averageRank: ranks.length ? average(ranks) : null,
  };
}

export interface StudentStanding {
  studentId: string;
  average: number;
  examsTaken: number;
  rank: number;
}

/** Ranks students by their average percentage across all attempted exams. */
export function overallStandings(exams: Exam[], marks: Mark[]): StudentStanding[] {
  const maxByExam = new Map(exams.map((exam) => [exam.id, exam.maxMarks]));
  const percentagesByStudent = new Map<string, number[]>();
  for (const mark of marks) {
    const max = maxByExam.get(mark.examId);
    if (mark.score === null || !max) continue;
    const list = percentagesByStudent.get(mark.studentId) ?? [];
    list.push(scorePercentage(mark.score, max));
    percentagesByStudent.set(mark.studentId, list);
  }

  const standings = [...percentagesByStudent.entries()]
    .map(([studentId, values]) => ({ studentId, average: average(values), examsTaken: values.length }))
    .sort((a, b) => b.average - a.average);

  return standings.map((standing) => ({
    ...standing,
    rank: standings.findIndex((other) => other.average === standing.average) + 1,
  }));
}

/**
 * Students who need attention: everyone averaging below the pass mark, plus
 * the bottom three when the class is large enough for that to be meaningful.
 */
export function lowPerformers<T extends StudentStanding>(standings: T[], passMark: number): T[] {
  const flagged = standings.filter((s) => s.average < passMark);
  const bottom = standings.length > 5 ? standings.slice(-3) : [];
  return [...flagged, ...bottom.filter((s) => !flagged.includes(s))];
}
