import type { Request, RequestHandler } from 'express';
import { unauthorized } from '../common/errors';
import type { AuthService } from '../modules/auth/auth.service';

/**
 * Reads the session token from the httpOnly cookie (browser) or an
 * `Authorization: Bearer` header (API clients, tests) and attaches `req.user`.
 */
export function createAuthenticate(auth: AuthService, cookieName: string): RequestHandler {
  return async (req, _res, next) => {
    try {
      const token = extractToken(req, cookieName);
      if (!token) throw unauthorized();
      req.user = await auth.resolveSession(token);
      next();
    } catch (error) {
      next(error);
    }
  };
}

function extractToken(req: Request, cookieName: string): string | undefined {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice('Bearer '.length).trim();
  return req.cookies?.[cookieName];
}
