import { randomBytes } from 'node:crypto';
import { Router, type CookieOptions, type RequestHandler, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { badRequest } from '../../common/errors';
import { currentUser, sendNoContent, sendOk } from '../../common/http';
import type { AuthUser } from '../../common/types';
import type { AppConfig } from '../../config/env';
import { AuthService, LoginError, type GoogleLoginIntent } from './auth.service';
import type { TokenService } from './token.service';

const STATE_COOKIE = 'tms_oauth_state';

const passwordLoginSchema = z.object({
  identifier: z.string().trim().min(1, 'Email or student ID is required'),
  password: z.string().min(1, 'Password is required'),
});
const devLoginSchema = z.object({ role: z.enum(['teacher', 'student']), studentId: z.string().optional() });
const changePasswordSchema = z.object({
  currentPassword: z.string().optional(),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(100),
});

/**
 * Authentication API.
 *
 * Google flow:  GET /auth/google?as=teacher|student  ->  Google consent  ->
 *               GET /auth/google/callback  ->  session cookie set  ->  redirect to the frontend.
 * The OAuth `state` parameter is bound to a short-lived httpOnly cookie to prevent CSRF/login fixation.
 */
export function createAuthRouter(
  service: AuthService,
  tokens: TokenService,
  config: AppConfig,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.env === 'test' ? 1000 : 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, error: { code: 'TOO_MANY_REQUESTS', message: 'Too many sign-in attempts. Try again later.' } },
  });

  const baseCookie: CookieOptions = {
    httpOnly: true,
    secure: config.auth.cookieSecure,
    sameSite: config.auth.cookieSameSite,
    path: '/',
  };

  const startSession = (res: Response, user: AuthUser) => {
    res.cookie(config.auth.cookieName, service.issueSessionToken(user), { ...baseCookie, maxAge: tokens.sessionMaxAgeMs() });
  };

  router.get('/options', (_req, res) => sendOk(res, service.loginOptions()));

  router.get('/google', async (req, res) => {
    const intent: GoogleLoginIntent = req.query.as === 'teacher' ? 'teacher' : 'student';
    const state = `${intent}.${randomBytes(24).toString('hex')}`;
    res.cookie(STATE_COOKIE, state, { ...baseCookie, sameSite: 'lax', maxAge: 10 * 60 * 1000 });
    res.redirect(await service.googleAuthorizationUrl(intent, state, req.query.consent === '1'));
  });

  router.get('/google/callback', async (req, res) => {
    const loginUrl = `${config.frontendUrl}/login`;
    const expectedState = req.cookies?.[STATE_COOKIE];
    res.clearCookie(STATE_COOKIE, { ...baseCookie, sameSite: 'lax' });

    if (req.query.error) return res.redirect(`${loginUrl}?error=google_cancelled`);
    if (!expectedState || req.query.state !== expectedState || typeof req.query.code !== 'string') {
      return res.redirect(`${loginUrl}?error=invalid_state`);
    }

    try {
      const user = await service.completeGoogleLogin(req.query.code);
      startSession(res, user);
      res.redirect(`${config.frontendUrl}/${user.role}`);
    } catch (error) {
      if (error instanceof LoginError && error.loginCode === 'drive_consent_required') {
        return res.redirect('/api/auth/google?as=teacher&consent=1');
      }
      const code = error instanceof LoginError ? error.loginCode : 'google_failed';
      res.redirect(`${loginUrl}?error=${code}`);
    }
  });

  router.post('/login', loginLimiter, async (req, res) => {
    const { identifier, password } = passwordLoginSchema.parse(req.body);
    const user = await service.loginWithPassword(identifier, password);
    startSession(res, user);
    sendOk(res, await service.profile(user));
  });

  router.post('/dev-login', loginLimiter, async (req, res) => {
    if (!config.auth.devLoginEnabled) throw badRequest('Development login is disabled');
    const { role, studentId } = devLoginSchema.parse(req.body);
    const user = await service.devLogin(role, studentId);
    startSession(res, user);
    sendOk(res, await service.profile(user));
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(config.auth.cookieName, baseCookie);
    sendNoContent(res);
  });

  router.get('/me', authenticate, async (req, res) => {
    sendOk(res, await service.profile(currentUser(req)));
  });

  /** Short-lived token for the Socket.IO handshake (the session cookie itself stays httpOnly). */
  router.get('/socket-token', authenticate, (req, res) => {
    sendOk(res, { token: service.issueSocketToken(currentUser(req)) });
  });

  router.post('/change-password', authenticate, loginLimiter, async (req, res) => {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    await service.changePassword(currentUser(req), currentPassword, newPassword);
    sendNoContent(res);
  });

  return router;
}
