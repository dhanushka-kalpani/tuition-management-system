import { Readable } from 'node:stream';
import { notFound } from '../../common/errors';
import type { BackupInfo, BackupTarget } from '../../storage/storage.types';
import type { DriveClientProvider } from './drive-client';
import type { DriveFolderManager } from './drive-folder-manager';

/** Stores backup bundles in `TuitionManagement/Backups`. The Drive file id is the backup id. */
export class DriveBackupTarget implements BackupTarget {
  constructor(
    private readonly clients: DriveClientProvider,
    private readonly folders: DriveFolderManager,
  ) {}

  async saveBundle(name: string, content: Buffer): Promise<BackupInfo> {
    const drive = await this.clients.getClient();
    const created = await drive.files.create({
      requestBody: { name, mimeType: 'application/json', parents: [await this.folders.folderId('backups')] },
      media: { mimeType: 'application/json', body: Readable.from([content]) },
      fields: 'id,name,createdTime,size',
    });
    return {
      id: created.data.id!,
      name: created.data.name ?? name,
      createdAt: created.data.createdTime ?? new Date().toISOString(),
      size: Number(created.data.size ?? content.length),
    };
  }

  async listBundles(): Promise<BackupInfo[]> {
    const drive = await this.clients.getClient();
    const folderId = await this.folders.folderId('backups');
    const response = await drive.files.list({
      q: `'${folderId}' in parents and trashed=false`,
      fields: 'files(id,name,createdTime,size)',
      orderBy: 'createdTime desc',
      pageSize: 100,
    });
    return (response.data.files ?? []).map((file) => ({
      id: file.id!,
      name: file.name ?? 'backup.json',
      createdAt: file.createdTime ?? '',
      size: file.size ? Number(file.size) : undefined,
    }));
  }

  async loadBundle(id: string): Promise<Buffer> {
    const drive = await this.clients.getClient();
    const folderId = await this.folders.folderId('backups');
    const metadata = await drive.files.get({ fileId: id, fields: 'parents' }).catch(() => null);
    // Only allow restoring files that actually live in the Backups folder.
    if (!metadata?.data.parents?.includes(folderId)) throw notFound('Backup');
    const response = await drive.files.get({ fileId: id, alt: 'media' }, { responseType: 'arraybuffer' });
    return Buffer.from(response.data as ArrayBuffer);
  }

  async deleteBundle(id: string): Promise<void> {
    const drive = await this.clients.getClient();
    await drive.files.delete({ fileId: id });
  }
}
