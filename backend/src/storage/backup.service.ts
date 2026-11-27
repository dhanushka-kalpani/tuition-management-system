import type { Logger } from '../common/logger';
import { badRequest } from '../common/errors';
import type { BackupInfo, BackupTarget, DocumentStore } from './storage.types';

interface BackupBundle {
  format: 'tms-backup';
  formatVersion: 1;
  createdAt: string;
  documents: Record<string, unknown>;
}

/**
 * Backup and recovery for all collections.
 *
 * A backup is a single JSON bundle containing every collection document,
 * written to the driver's backup location (Drive: TuitionManagement/Backups).
 * Restoring writes each document back and then asks repositories to drop
 * their caches. A safety backup is always taken before a restore.
 * Uploaded files are not duplicated – they are never modified in place.
 */
export class BackupService {
  constructor(
    private readonly documents: DocumentStore,
    private readonly target: BackupTarget,
    private readonly onRestored: () => void,
    private readonly retention: number,
    private readonly logger: Logger,
  ) {}

  async createBackup(reason: 'manual' | 'scheduled' | 'pre-restore' = 'manual'): Promise<BackupInfo> {
    const names = await this.documents.list();
    const bundle: BackupBundle = { format: 'tms-backup', formatVersion: 1, createdAt: new Date().toISOString(), documents: {} };
    for (const name of names) {
      const document = await this.documents.read(name);
      if (document) bundle.documents[name] = document.data;
    }
    const stamp = bundle.createdAt.replace(/[:.]/g, '-');
    const info = await this.target.saveBundle(`backup-${stamp}-${reason}.json`, Buffer.from(JSON.stringify(bundle)));
    await this.applyRetention();
    this.logger.info('Backup created', { name: info.name, collections: names.length });
    return info;
  }

  listBackups(): Promise<BackupInfo[]> {
    return this.target.listBundles();
  }

  async restoreBackup(backupId: string): Promise<{ restoredCollections: string[] }> {
    return this.restoreFromBundle(await this.target.loadBundle(backupId), backupId);
  }

  /** Restores from raw bundle bytes (also used to import a backup taken with another storage driver). */
  async restoreFromBundle(raw: Buffer, label = 'imported bundle'): Promise<{ restoredCollections: string[] }> {
    let bundle: BackupBundle;
    try {
      bundle = JSON.parse(raw.toString('utf8'));
    } catch {
      throw badRequest('Backup file is not valid JSON');
    }
    if (bundle.format !== 'tms-backup' || typeof bundle.documents !== 'object') {
      throw badRequest('File is not a recognised backup');
    }

    await this.createBackup('pre-restore');
    const restored: string[] = [];
    for (const [name, data] of Object.entries(bundle.documents)) {
      await this.documents.write(name, data); // unconditional overwrite
      restored.push(name);
    }
    this.onRestored();
    this.logger.warn('Backup restored', { source: label, collections: restored.length });
    return { restoredCollections: restored };
  }

  private async applyRetention(): Promise<void> {
    const bundles = await this.target.listBundles();
    const sorted = [...bundles].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    for (const old of sorted.slice(this.retention)) {
      await this.target.deleteBundle(old.id);
    }
  }
}
