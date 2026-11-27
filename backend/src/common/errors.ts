/**
 * Application error hierarchy.
 *
 * Services throw these errors; the central error handler converts them into
 * the standard `{ success: false, error }` response. Anything that is not an
 * AppError is treated as an unexpected 500.
 */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const badRequest = (message: string, details?: unknown) => new AppError(400, 'BAD_REQUEST', message, details);
export const unauthorized = (message = 'Authentication required') => new AppError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'You do not have permission to perform this action') =>
  new AppError(403, 'FORBIDDEN', message);
export const notFound = (resource = 'Resource') => new AppError(404, 'NOT_FOUND', `${resource} not found`);
export const conflict = (message: string) => new AppError(409, 'CONFLICT', message);
export const serviceUnavailable = (message: string) => new AppError(503, 'SERVICE_UNAVAILABLE', message);

/** Raised by storage when a write is based on stale data (optimistic concurrency). */
export class VersionConflictError extends AppError {
  constructor(documentName: string) {
    super(409, 'VERSION_CONFLICT', `"${documentName}" was modified by another operation. Please retry.`);
    this.name = 'VersionConflictError';
  }
}
