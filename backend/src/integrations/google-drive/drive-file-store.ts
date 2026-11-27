import type { Readable } from 'node:stream';
import { Readable as ReadableStream } from 'node:stream';
import { notFound } from '../../common/errors';
import type { FileContent, FileFolder, FileStore, StoredFile } from '../../storage/storage.types';
import type { DriveClientProvider } from './drive-client';
import type { DriveFolderManager } from './drive-folder-manager';

/**
 * Stores uploaded files and generated reports in the teacher's Drive.
 *
 * Files are private to the teacher's account – nothing is shared publicly.
 * Students download files *through the API*, which checks their permission
 * first and then streams the bytes from Drive. This means students never get
 * Drive links or any access to the teacher's Drive.
 */
export class DriveFileStore implements FileStore {
  constructor(
    private readonly clients: DriveClientProvider,
    private readonly folders: DriveFolderManager,
  ) {}

  async save(input: { folder: FileFolder; name: string; mimeType: string; data: Buffer }): Promise<StoredFile> {
    const drive = await this.clients.getClient();
    const created = await drive.files.create({
      requestBody: { name: input.name, mimeType: input.mimeType, parents: [await this.folders.folderId(input.folder)] },
      media: { mimeType: input.mimeType, body: ReadableStream.from([input.data]) },
      fields: 'id,name,mimeType,size',
    });
    return {
      fileId: created.data.id!,
      name: created.data.name ?? input.name,
      mimeType: created.data.mimeType ?? input.mimeType,
      size: Number(created.data.size ?? input.data.length),
    };
  }

  async read(fileId: string): Promise<FileContent> {
    const drive = await this.clients.getClient();
    try {
      const metadata = await drive.files.get({ fileId, fields: 'name,mimeType,size,trashed' });
      if (metadata.data.trashed) throw notFound('File');
      const response = await drive.files.get({ fileId, alt: 'media' }, { responseType: 'stream' });
      return {
        stream: response.data as unknown as Readable,
        name: metadata.data.name ?? 'file',
        mimeType: metadata.data.mimeType ?? 'application/octet-stream',
        size: metadata.data.size ? Number(metadata.data.size) : undefined,
      };
    } catch (error) {
      if (isDriveNotFound(error)) throw notFound('File');
      throw error;
    }
  }

  async delete(fileId: string): Promise<void> {
    const drive = await this.clients.getClient();
    try {
      // Move to Drive trash rather than permanently deleting, so mistakes are recoverable for 30 days.
      await drive.files.update({ fileId, requestBody: { trashed: true } });
    } catch (error) {
      if (!isDriveNotFound(error)) throw error;
    }
  }
}

const isDriveNotFound = (error: unknown): boolean => (error as { code?: number })?.code === 404;
