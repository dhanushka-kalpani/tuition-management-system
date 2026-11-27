import type { Submission, SubmissionStatus } from './assignments.types';

/** Pure assignment business rules (unit tested). */

export function isLate(submittedAt: Date | string, dueDate: string): boolean {
  return new Date(submittedAt).getTime() > new Date(dueDate).getTime();
}

export function submissionStatus(submission: Submission | undefined): SubmissionStatus {
  if (!submission) return 'pending';
  if (submission.evaluatedAt) return 'evaluated';
  return submission.late ? 'late' : 'submitted';
}

/** Why a student may not (re)submit right now, or null if they may. */
export function submissionBlocker(
  assignment: { dueDate: string; allowLateSubmissions: boolean },
  existing: Submission | undefined,
  now: Date,
): string | null {
  if (existing?.evaluatedAt) return 'This assignment has already been evaluated';
  if (isLate(now, assignment.dueDate) && !assignment.allowLateSubmissions) {
    return 'The deadline has passed and late submissions are not accepted';
  }
  return null;
}
