import { OAuth2Client } from 'google-auth-library';
import type { AppConfig } from '../../config/env';

/**
 * Google OAuth scopes.
 *
 * Everyone signs in with `openid email profile`. The teacher additionally
 * grants `drive.file`, which only lets this app see files *it created* –
 * it can never read the rest of the teacher's Drive.
 */
export const LOGIN_SCOPES = ['openid', 'email', 'profile'];
export const TEACHER_SCOPES = [...LOGIN_SCOPES, 'https://www.googleapis.com/auth/drive.file'];

export function createOAuthClient(config: AppConfig): OAuth2Client {
  if (!config.google.enabled) {
    throw new Error('Google OAuth is not configured (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REDIRECT_URI)');
  }
  return new OAuth2Client({
    clientId: config.google.clientId,
    clientSecret: config.google.clientSecret,
    redirectUri: config.google.redirectUri,
  });
}
