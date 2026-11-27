export type Role = 'teacher' | 'student';

/** Identity attached to each authenticated request (decoded from the session JWT). */
export interface AuthUser {
  /** "teacher" for the teacher; the student record id for students. */
  userId: string;
  role: Role;
  email: string;
  name: string;
}

/** Fields shared by every persisted record. */
export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
}

/** Metadata for a file held by the FileStore (Drive file or local file). */
export interface FileReference {
  fileId: string;
  name: string;
  mimeType: string;
  size: number;
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** The single teacher account always uses this id. */
export const TEACHER_USER_ID = 'teacher';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
