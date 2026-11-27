import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * Persists the teacher's Google Drive refresh token on the server.
 *
 * The refresh token is what lets the backend act on the teacher's Drive while
 * the teacher is offline. It is never sent to the browser. It is stored
 * encrypted with AES-256-GCM (key derived from TOKEN_ENCRYPTION_KEY) at
 * `<DATA_DIR>/secrets/drive-token.enc`.
 *
 * On hosts with an ephemeral filesystem (e.g. Render free tier) set
 * GOOGLE_DRIVE_REFRESH_TOKEN instead; it takes effect when no file exists.
 */
export class DriveTokenStore {
  private readonly filePath: string;
  private readonly key: Buffer;
  private cached: string | null | undefined;

  constructor(dataDir: string, encryptionSecret: string, private readonly envToken?: string) {
    this.filePath = path.join(dataDir, 'secrets', 'drive-token.enc');
    this.key = createHash('sha256').update(encryptionSecret).digest();
  }

  async getRefreshToken(): Promise<string | null> {
    if (this.cached !== undefined) return this.cached;
    this.cached = (await this.readFromFile()) ?? this.envToken ?? null;
    return this.cached;
  }

  async saveRefreshToken(token: string): Promise<void> {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
    const payload = [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64')).join('.');
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(this.filePath, payload, { mode: 0o600 });
    this.cached = token;
  }

  async clear(): Promise<void> {
    await fs.rm(this.filePath, { force: true });
    this.cached = this.envToken ?? null;
  }

  private async readFromFile(): Promise<string | null> {
    try {
      const [iv, tag, data] = (await fs.readFile(this.filePath, 'utf8')).split('.').map((part) => Buffer.from(part, 'base64'));
      const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    } catch {
      return null; // missing file or key changed – treat as "not connected"
    }
  }
}
