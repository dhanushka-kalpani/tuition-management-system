import type { RequestHandler } from 'express';
import { forbidden, unauthorized } from '../common/errors';
import type { Role } from '../common/types';

/** Restricts a route to the given roles. Must run after `authenticate`. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };
}

export const teacherOnly = requireRole('teacher');
export const studentOnly = requireRole('student');
