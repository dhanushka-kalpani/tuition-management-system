import { createReadStream, promises as fs } from 'node:fs';
import path from 'node:path';
import { notFound } from '../../common/errors';
import { newId } from '../../common/utils';
import type { FileContent, FileFolder, FileStore, StoredFile } from '../storage.types';

interface FileMetadata extends StoredFile {
  folder: FileFolder;
  createdAt: string;
}

const SAFE_ID = /^[0-9a-f-]{36}$/;

/**
 * Stores uploaded files on local disk as `<dir>/<id>.bin` with a JSON sidecar
 * holding the original name and MIME type. File ids are UUIDs and validated
 * before use, so a crafted id cannot escape the directory.
 */
export class LocalFileStore implements FileStore {
  constructor(private readonly directory: string) {}

  async save(input: { folder: FileFolder; name: string; mimeType: string; data: Buffer }): Promise<StoredFile> {
    await fs.mkdir(this.directory, { recursive: true });
    const metadata: FileMetadata = {
      fileId: newId(),
      name: input.name,
      mimeType: input.mimeType,
      size: input.data.length,
      folder: input.folder,
      createdAt: new Date().toISOString(),
    };
    await fs.writeFile(this.binaryPath(metadata.fileId), input.data);
    await fs.writeFile(this.metadataPath(metadata.fileId), JSON.stringify(metadata));
    return { fileId: metadata.fileId, name: metadata.name, mimeType: metadata.mimeType, size: metadata.size };
  }

  async read(fileId: string): Promise<FileContent> {
    const metadata = await this.readMetadata(fileId);
    return {
      stream: createReadStream(this.binaryPath(fileId)),
      name: metadata.name,
      mimeType: metadata.mimeType,
      size: metadata.size,
    };
  }

  async delete(fileId: string): Promise<void> {
    if (!SAFE_ID.test(fileId)) return;
    await fs.rm(this.binaryPath(fileId), { force: true });
    await fs.rm(this.metadataPath(fileId), { force: true });
  }

  private async readMetadata(fileId: string): Promise<FileMetadata> {
    if (!SAFE_ID.test(fileId)) throw notFound('File');
    try {
      return JSON.parse(await fs.readFile(this.metadataPath(fileId), 'utf8'));
    } catch {
      throw notFound('File');
    }
  }

  private binaryPath(fileId: string): string {
    return path.join(this.directory, `${fileId}.bin`);
  }

  private metadataPath(fileId: string): string {
    return path.join(this.directory, `${fileId}.json`);
  }
}
