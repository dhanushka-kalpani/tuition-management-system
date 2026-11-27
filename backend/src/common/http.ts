import type { Request, Response } from 'express';
import { unauthorized, forbidden } from './errors';
import type { AuthUser } from './types';

/**
 * Consistent API response helpers.
 *
 * Success:  { success: true, data, meta? }
 * Failure:  { success: false, error: { code, message, details? } }   (see error-handler middleware)
 */
export function sendOk<T>(res: Response, data: T, status = 200, meta?: Record<string, unknown>): void {
  res.status(status).json(meta ? { success: true, data, meta } : { success: true, data });
}

export function sendCreated<T>(res: Response, data: T): void {
  sendOk(res, data, 201);
}

export function sendNoContent(res: Response): void {
  res.status(204).end();
}

/** Returns the authenticated user or throws 401. Use inside routes guarded by `authenticate`. */
export function currentUser(req: Request): AuthUser {
  if (!req.user) throw unauthorized();
  return req.user;
}

/**
 * Resolves which student's data the caller may read.
 * Teachers may read any student; students may only read their own records.
 */
export function resolveStudentScope(req: Request, requestedStudentId: string | undefined): string | undefined {
  const user = currentUser(req);
  if (user.role === 'teacher') return requestedStudentId;
  if (requestedStudentId && requestedStudentId !== user.userId) {
    throw forbidden('Students can only access their own records');
  }
  return user.userId;
}

/** Sets headers for a file download, quoting the file name safely. */
export function setDownloadHeaders(res: Response, fileName: string, mimeType: string, inline = false): void {
  const safeName = fileName.replace(/["\\\r\n]/g, '_');
  res.setHeader('Content-Type', mimeType);
  res.setHeader(
    'Content-Disposition',
    `${inline ? 'inline' : 'attachment'}; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
  );
}
