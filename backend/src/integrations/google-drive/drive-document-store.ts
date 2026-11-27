import { Readable } from 'node:stream';
import { VersionConflictError } from '../../common/errors';
import type { DocumentStore, VersionedDocument } from '../../storage/storage.types';
import { DriveClientProvider, escapeQuery } from './drive-client';
import type { DriveFolderManager } from './drive-folder-manager';

const JSON_MIME = 'application/json';

/**
 * Stores collection documents as `TuitionManagement/Database/<name>.json`.
 *
 * Concurrency: Drive assigns every file a monotonically increasing `version`
 * that changes on each modification. Reads fetch the version *before* the
 * content, so a concurrent change can only cause a (safe) false conflict,
 * never a silent overwrite. Writes compare the current version with the one
 * the caller read and throw VersionConflictError on mismatch.
 */
export class DriveDocumentStore implements DocumentStore {
  private readonly fileIds = new Map<string, string>();

  constructor(
    private readonly clients: DriveClientProvider,
    private readonly folders: DriveFolderManager,
  ) {}

  async read<T>(name: string): Promise<VersionedDocument<T> | null> {
    const fileId = await this.findFileId(name);
    if (!fileId) return null;
    const drive = await this.clients.getClient();
    const metadata = await drive.files.get({ fileId, fields: 'version' });
    const content = await drive.files.get({ fileId, alt: 'media' }, { responseType: 'arraybuffer' });
    const text = Buffer.from(content.data as ArrayBuffer).toString('utf8');
    return { data: JSON.parse(text) as T, version: String(metadata.data.version) };
  }

  async write<T>(name: string, data: T, expectedVersion?: string | null): Promise<string> {
    const drive = await this.clients.getClient();
    const fileId = await this.findFileId(name);
    const body = JSON.stringify(data);

    if (expectedVersion !== undefined) {
      const currentVersion = fileId ? String((await drive.files.get({ fileId, fields: 'version' })).data.version) : null;
      if (currentVersion !== expectedVersion) throw new VersionConflictError(name);
    }

    if (fileId) {
      const updated = await drive.files.update({
        fileId,
        media: { mimeType: JSON_MIME, body: Readable.from([body]) },
        fields: 'version',
      });
      return String(updated.data.version);
    }

    const created = await drive.files.create({
      requestBody: { name: `${name}.json`, mimeType: JSON_MIME, parents: [await this.folders.folderId('database')] },
      media: { mimeType: JSON_MIME, body: Readable.from([body]) },
      fields: 'id,version',
    });
    this.fileIds.set(name, created.data.id!);
    return String(created.data.version);
  }

  async list(): Promise<string[]> {
    const drive = await this.clients.getClient();
    const folderId = await this.folders.folderId('database');
    const names: string[] = [];
    let pageToken: string | undefined;
    do {
      const response = await drive.files.list({
        q: `'${folderId}' in parents and mimeType='${JSON_MIME}' and trashed=false`,
        fields: 'nextPageToken, files(id,name)',
        pageSize: 200,
        pageToken,
      });
      for (const file of response.data.files ?? []) {
        const name = file.name!.replace(/\.json$/, '');
        this.fileIds.set(name, file.id!);
        names.push(name);
      }
      pageToken = response.data.nextPageToken ?? undefined;
    } while (pageToken);
    return names;
  }

  clearCache(): void {
    this.fileIds.clear();
  }

  private async findFileId(name: string): Promise<string | null> {
    const cached = this.fileIds.get(name);
    if (cached) return cached;
    const drive = await this.clients.getClient();
    const folderId = await this.folders.folderId('database');
    const response = await drive.files.list({
      q: `name='${escapeQuery(`${name}.json`)}' and '${folderId}' in parents and trashed=false`,
      fields: 'files(id)',
      pageSize: 1,
    });
    const id = response.data.files?.[0]?.id ?? null;
    if (id) this.fileIds.set(name, id);
    return id;
  }
}
