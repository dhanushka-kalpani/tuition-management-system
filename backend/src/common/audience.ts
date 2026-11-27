import type { Audience } from './events';

/** Content shared either with every student or with a chosen subset. */
export interface Targeted {
  audience: 'all' | 'selected';
  studentIds: string[];
}

export function isVisibleToStudent(item: Targeted, studentId: string): boolean {
  return item.audience === 'all' || item.studentIds.includes(studentId);
}

export function toAudience(item: Targeted): Audience {
  return item.audience === 'all' ? 'all' : item.studentIds;
}
