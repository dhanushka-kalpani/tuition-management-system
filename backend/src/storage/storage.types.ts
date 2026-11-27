import type { Readable } from 'node:stream';

/**
 * Storage abstraction.
 *
 * Business modules only depend on the interfaces in this file:
 *  - `Repository<T>`  – CRUD over a collection of records
 *  - `FileStore`      – binary files (uploads, generated reports)
 *  - `BackupService`  – snapshots of all collections
 *
 * The current implementations persist collections as JSON documents
 * (locally or in Google Drive). A future SQL implementation only has to
 * provide the same interfaces; no service, controller or frontend code changes.
 */

export interface Entity {
  id: string;
}

export interface Repository<T extends Entity> {
  findAll(): Promise<T[]>;
  findMany(predicate: (item: T) => boolean): Promise<T[]>;
  findOne(predicate: (item: T) => boolean): Promise<T | null>;
  findById(id: string): Promise<T | null>;
  count(predicate?: (item: T) => boolean): Promise<number>;
  insert(item: T): Promise<T>;
  insertMany(items: T[]): Promise<T[]>;
  /** Applies a partial patch or an updater function. Throws NotFound if the id does not exist. */
  update(id: string, changes: Partial<T> | ((current: T) => T)): Promise<T>;
  /** Updates every matching record in a single write. Returns the number of records changed. */
  updateMany(predicate: (item: T) => boolean, changes: Partial<T> | ((current: T) => T)): Promise<number>;
  delete(id: string): Promise<boolean>;
  deleteMany(predicate: (item: T) => boolean): Promise<number>;
}

/** A JSON document together with an opaque version used for optimistic concurrency checks. */
export interface VersionedDocument<T> {
  data: T;
  version: string;
}

/**
 * Low-level persistence of named JSON documents (one per collection).
 * Implementations must reject a write whose `expectedVersion` no longer
 * matches the stored version by throwing `VersionConflictError`.
 */
export interface DocumentStore {
  read<T>(name: string): Promise<VersionedDocument<T> | null>;
  /** Pass `expectedVersion: null` to require that the document does not exist yet; omit to skip the check. */
  write<T>(name: string, data: T, expectedVersion?: string | null): Promise<string>;
  list(): Promise<string[]>;
}

/** Logical folders for stored files. Each driver maps these to physical locations. */
export type FileFolder =
  | 'resources/pdfs'
  | 'resources/notes'
  | 'resources/videos'
  | 'assignments/attachments'
  | 'assignments/submissions'
  | 'messages/attachments'
  | 'students/avatars'
  | 'reports/academic'
  | 'reports/attendance'
  | 'reports/financial';

export interface StoredFile {
  fileId: string;
  name: string;
  mimeType: string;
  size: number;
}

export interface FileContent {
  stream: Readable;
  name: string;
  mimeType: string;
  size?: number;
}

export interface FileStore {
  save(input: { folder: FileFolder; name: string; mimeType: string; data: Buffer }): Promise<StoredFile>;
  read(fileId: string): Promise<FileContent>;
  delete(fileId: string): Promise<void>;
}

export interface BackupInfo {
  id: string;
  name: string;
  createdAt: string;
  size?: number;
}

/** Where backup bundles are kept (a local folder or the Drive "Backups" folder). */
export interface BackupTarget {
  saveBundle(name: string, content: Buffer): Promise<BackupInfo>;
  listBundles(): Promise<BackupInfo[]>;
  loadBundle(id: string): Promise<Buffer>;
  deleteBundle(id: string): Promise<void>;
}

export interface StorageStatus {
  driver: 'local' | 'google-drive';
  connected: boolean;
  location: string;
  message?: string;
}
