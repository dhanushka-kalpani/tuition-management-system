import type { OAuth2Client } from 'google-auth-library';
import { AppError, badRequest, forbidden, unauthorized } from '../../common/errors';
import type { Logger } from '../../common/logger';
import { TEACHER_USER_ID, type AuthUser } from '../../common/types';
import type { AppConfig } from '../../config/env';
import { LOGIN_SCOPES, TEACHER_SCOPES } from '../../integrations/google-drive/google-oauth-client';
import type { DriveConnection } from '../../storage/storage-provider';
import type { StudentService } from '../students/students.service';
import type { AccountService } from './account.service';
import type { TokenService } from './token.service';

export type GoogleLoginIntent = 'teacher' | 'student';

/** Error codes passed back to the login page as `?error=` after a failed Google sign-in. */
export type LoginErrorCode = 'not_registered' | 'account_inactive' | 'email_unverified' | 'google_failed' | 'drive_consent_required';

export class LoginError extends AppError {
  constructor(public readonly loginCode: LoginErrorCode, message: string) {
    super(403, 'LOGIN_FAILED', message);
  }
}

/**
 * Authentication use-cases:
 *  - Google OAuth sign-in for the teacher (also connects Drive storage) and for registered students
 *  - Password sign-in for students (email or student code)
 *  - Development-only sign-in for local testing without Google credentials
 *  - Session resolution on every request (rejects deactivated students immediately)
 */
export class AuthService {
  constructor(
    private readonly config: AppConfig,
    private readonly accounts: AccountService,
    private readonly students: StudentService,
    private readonly tokens: TokenService,
    private readonly driveConnection: DriveConnection | null,
    private readonly oauthClientFactory: () => OAuth2Client,
    private readonly logger: Logger,
  ) {}

  /** Which sign-in options the login page should show. */
  loginOptions() {
    return {
      googleEnabled: this.config.google.enabled,
      passwordEnabled: true,
      devLoginEnabled: this.config.auth.devLoginEnabled,
      storageDriver: this.config.storage.driver,
    };
  }

  // ---------------------------------------------------------------- Google OAuth

  async googleAuthorizationUrl(intent: GoogleLoginIntent, state: string, forceConsent = false): Promise<string> {
    if (!this.config.google.enabled) throw badRequest('Google sign-in is not configured');
    const wantsDrive = intent === 'teacher' && this.config.storage.driver === 'google-drive';
    // Google only returns a refresh token on the consent screen, so force it until Drive is connected.
    const needsConsent = forceConsent || (wantsDrive && !(await this.driveConnection?.isConnected()));
    return this.oauthClientFactory().generateAuthUrl({
      access_type: wantsDrive ? 'offline' : 'online',
      scope: wantsDrive ? TEACHER_SCOPES : LOGIN_SCOPES,
      state,
      prompt: needsConsent ? 'consent' : 'select_account',
      include_granted_scopes: true,
    });
  }

  /** Exchanges the OAuth code, identifies the user by verified email and returns their session identity. */
  async completeGoogleLogin(code: string): Promise<AuthUser> {
    const client = this.oauthClientFactory();
    let profile: { email: string; sub: string; name?: string; picture?: string };
    let refreshToken: string | undefined;
    try {
      const { tokens } = await client.getToken(code);
      const ticket = await client.verifyIdToken({ idToken: tokens.id_token!, audience: this.config.google.clientId });
      const payload = ticket.getPayload();
      if (!payload?.email) throw new Error('Google did not return an email address');
      if (!payload.email_verified) throw new LoginError('email_unverified', 'Your Google email address is not verified');
      profile = { email: payload.email.toLowerCase(), sub: payload.sub, name: payload.name, picture: payload.picture };
      refreshToken = tokens.refresh_token ?? undefined;
    } catch (error) {
      if (error instanceof LoginError) throw error;
      this.logger.warn('Google token exchange failed', { error: (error as Error).message });
      throw new LoginError('google_failed', 'Google sign-in failed. Please try again.');
    }

    if (profile.email === this.config.auth.teacherEmail) {
      return this.completeTeacherGoogleLogin(profile, refreshToken);
    }
    return this.completeStudentGoogleLogin(profile);
  }

  private async completeTeacherGoogleLogin(
    profile: { email: string; sub: string; name?: string; picture?: string },
    refreshToken: string | undefined,
  ): Promise<AuthUser> {
    if (this.driveConnection) {
      if (refreshToken) {
        await this.driveConnection.connect(refreshToken);
        this.logger.info('Teacher connected Google Drive storage');
      } else if (!(await this.driveConnection.isConnected())) {
        throw new LoginError('drive_consent_required', 'Please grant Google Drive access to continue.');
      }
    }
    const name = profile.name ?? this.config.auth.teacherName;
    await this.accounts.ensureAccount({ id: TEACHER_USER_ID, role: 'teacher', email: profile.email, name });
    await this.accounts.recordLogin(TEACHER_USER_ID, { googleSub: profile.sub, picture: profile.picture, name });
    return { userId: TEACHER_USER_ID, role: 'teacher', email: profile.email, name };
  }

  private async completeStudentGoogleLogin(profile: { email: string; sub: string; picture?: string }): Promise<AuthUser> {
    const student = await this.students.findByEmail(profile.email);
    if (!student) throw new LoginError('not_registered', 'This Google account is not registered. Ask your teacher to register your email.');
    if (student.status !== 'active') throw new LoginError('account_inactive', 'Your account has been deactivated.');
    await this.accounts.ensureAccount({ id: student.id, role: 'student', email: student.email, name: student.fullName });
    await this.accounts.recordLogin(student.id, { googleSub: profile.sub, picture: profile.picture });
    return { userId: student.id, role: 'student', email: student.email, name: student.fullName };
  }

  // ---------------------------------------------------------------- Password

  /** Students sign in with their email or student code plus password. */
  async loginWithPassword(identifier: string, password: string): Promise<AuthUser> {
    const student = identifier.includes('@')
      ? await this.students.findByEmail(identifier)
      : await this.students.findByCode(identifier);

    const valid = await this.accounts.verifyPassword(student?.id ?? '__none__', password);
    if (!student || !valid) throw unauthorized('Invalid credentials');
    if (student.status !== 'active') throw forbidden('Your account has been deactivated. Please contact your teacher.');

    await this.accounts.recordLogin(student.id);
    return { userId: student.id, role: 'student', email: student.email, name: student.fullName };
  }

  async changePassword(user: AuthUser, currentPassword: string | undefined, newPassword: string): Promise<void> {
    if (user.role !== 'student') throw badRequest('The teacher signs in with Google and has no password');
    const account = await this.accounts.findById(user.userId);
    // Students who have only used Google sign-in may set a first password without the current one.
    if (account?.passwordHash) {
      if (!currentPassword || !(await this.accounts.verifyPassword(user.userId, currentPassword))) {
        throw badRequest('Current password is incorrect');
      }
    }
    await this.accounts.setPassword(user.userId, newPassword);
  }

  // ---------------------------------------------------------------- Development

  /** Signs in without credentials. Only reachable when ENABLE_DEV_LOGIN=true (never in production). */
  async devLogin(role: 'teacher' | 'student', studentId?: string): Promise<AuthUser> {
    if (!this.config.auth.devLoginEnabled) throw forbidden('Development login is disabled');
    if (role === 'teacher') {
      const { teacherEmail, teacherName } = this.config.auth;
      await this.accounts.ensureAccount({ id: TEACHER_USER_ID, role: 'teacher', email: teacherEmail, name: teacherName });
      await this.accounts.recordLogin(TEACHER_USER_ID);
      return { userId: TEACHER_USER_ID, role: 'teacher', email: teacherEmail, name: teacherName };
    }
    const student = studentId ? await this.students.findById(studentId) : (await this.students.listActive())[0];
    if (!student) throw badRequest('No student available. Register a student or run "npm run seed" first.');
    if (student.status !== 'active') throw forbidden('This student account is deactivated');
    return { userId: student.id, role: 'student', email: student.email, name: student.fullName };
  }

  // ---------------------------------------------------------------- Sessions

  issueSessionToken(user: AuthUser): string {
    return this.tokens.signSession(user);
  }

  issueSocketToken(user: AuthUser): string {
    return this.tokens.signSocket(user);
  }

  /** Verifies a token and re-checks that a student is still active, so deactivation takes effect immediately. */
  async resolveSession(token: string, purpose: 'session' | 'socket' = 'session'): Promise<AuthUser> {
    const user = this.tokens.verify(token, purpose);
    if (user.role === 'student') {
      const student = await this.students.findById(user.userId);
      if (!student || student.status !== 'active') throw unauthorized('Your account is no longer active');
      return { ...user, name: student.fullName, email: student.email };
    }
    if (user.userId !== TEACHER_USER_ID) throw unauthorized();
    return user;
  }

  async profile(user: AuthUser) {
    const account = await this.accounts.findById(user.userId);
    // Students' pictures are uploaded files served by the API; the teacher's comes from Google.
    const student = user.role === 'student' ? await this.students.findById(user.userId) : null;
    const picture = student
      ? student.avatarFileId
        ? `/api/students/${student.id}/avatar?v=${encodeURIComponent(student.updatedAt)}`
        : undefined
      : account?.picture;
    return {
      ...user,
      picture,
      hasPassword: Boolean(account?.passwordHash),
      lastLoginAt: account?.lastLoginAt,
    };
  }
}
