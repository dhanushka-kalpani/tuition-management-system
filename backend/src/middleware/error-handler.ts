import type { ErrorRequestHandler, RequestHandler } from 'express';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../common/errors';
import type { Logger } from '../common/logger';

/** 404 for unknown API routes. */
export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: `Route ${req.method} ${req.path} not found` } });
};

/**
 * Central error handler: the only place that turns exceptions into HTTP
 * responses, so every endpoint fails with the same response shape.
 */
export function createErrorHandler(logger: Logger, exposeInternalErrors: boolean): ErrorRequestHandler {
  return (error, req, res, _next) => {
    if (error instanceof ZodError) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
        },
      });
      return;
    }

    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        success: false,
        error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) },
      });
      return;
    }

    if (error instanceof MulterError) {
      const message = error.code === 'LIMIT_FILE_SIZE' ? 'Uploaded file is too large' : error.message;
      res.status(400).json({ success: false, error: { code: 'UPLOAD_ERROR', message } });
      return;
    }

    // Body-parser JSON syntax errors
    if (error?.type === 'entity.parse.failed') {
      res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'Malformed JSON body' } });
      return;
    }

    logger.error('Unhandled error', { method: req.method, path: req.path, error: error?.stack ?? String(error) });
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: exposeInternalErrors ? String(error?.message ?? error) : 'An unexpected error occurred',
      },
    });
  };
}
