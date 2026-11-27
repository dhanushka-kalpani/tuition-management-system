import { promises as fs } from 'node:fs';
import path from 'node:path';
import { notFound } from '../../common/errors';
import type { BackupInfo, BackupTarget } from '../storage.types';

const SAFE_BUNDLE = /^backup-[\w-]+\.json$/;

/** Keeps backup bundles in a local folder. The bundle file name doubles as its id. */
export class LocalBackupTarget implements BackupTarget {
  constructor(private readonly directory: string) {}

  async saveBundle(name: string, content: Buffer): Promise<BackupInfo> {
    await fs.mkdir(this.directory, { recursive: true });
    await fs.writeFile(path.join(this.directory, name), content);
    return { id: name, name, createdAt: new Date().toISOString(), size: content.length };
  }

  async listBundles(): Promise<BackupInfo[]> {
    let files: string[];
    try {
      files = await fs.readdir(this.directory);
    } catch {
      return [];
    }
    const bundles = await Promise.all(
      files
        .filter((file) => SAFE_BUNDLE.test(file))
        .map(async (file) => {
          const stats = await fs.stat(path.join(this.directory, file));
          return { id: file, name: file, createdAt: stats.mtime.toISOString(), size: stats.size };
        }),
    );
    return bundles.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async loadBundle(id: string): Promise<Buffer> {
    if (!SAFE_BUNDLE.test(id)) throw notFound('Backup');
    try {
      return await fs.readFile(path.join(this.directory, id));
    } catch {
      throw notFound('Backup');
    }
  }

  async deleteBundle(id: string): Promise<void> {
    if (!SAFE_BUNDLE.test(id)) return;
    await fs.rm(path.join(this.directory, id), { force: true });
  }
}
