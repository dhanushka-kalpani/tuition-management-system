import { drive, type drive_v3 } from '@googleapis/drive';
import { serviceUnavailable } from '../../common/errors';
import type { AppConfig } from '../../config/env';
import { createOAuthClient } from './google-oauth-client';
import type { DriveTokenStore } from './drive-token-store';

export const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';

/**
 * Supplies an authenticated Drive v3 client that acts as the teacher.
 *
 * The OAuth client refreshes short-lived access tokens automatically using
 * the stored refresh token. If the teacher has never connected Drive (or
 * revoked access), API calls fail with 503 and a clear instruction.
 */
export class DriveClientProvider {
  private client: drive_v3.Drive | null = null;

  constructor(
    private readonly config: AppConfig,
    private readonly tokens: DriveTokenStore,
  ) {}

  async isConnected(): Promise<boolean> {
    return Boolean(await this.tokens.getRefreshToken());
  }

  async getClient(): Promise<drive_v3.Drive> {
    if (this.client) return this.client;
    const refreshToken = await this.tokens.getRefreshToken();
    if (!refreshToken) {
      throw serviceUnavailable('Google Drive is not connected yet. The teacher must sign in with Google once to connect storage.');
    }
    const auth = createOAuthClient(this.config);
    auth.setCredentials({ refresh_token: refreshToken });
    // @googleapis/drive bundles its own google-auth-library typings; the runtime object is compatible.
    this.client = drive({ version: 'v3', auth: auth as never });
    return this.client;
  }

  /** Called after the teacher re-authorises so the next call uses the new refresh token. */
  reset(): void {
    this.client = null;
  }
}

/** Escapes a value for use inside a Drive query string literal. */
export const escapeQuery = (value: string): string => value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
