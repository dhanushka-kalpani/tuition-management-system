import path from 'node:path';
import type { AppConfig } from '../config/env';
import type { Logger } from '../common/logger';
import { DriveBackupTarget } from '../integrations/google-drive/drive-backup-target';
import { DriveClientProvider } from '../integrations/google-drive/drive-client';
import { DriveDocumentStore } from '../integrations/google-drive/drive-document-store';
import { DriveFileStore } from '../integrations/google-drive/drive-file-store';
import { DriveFolderManager } from '../integrations/google-drive/drive-folder-manager';
import { DriveTokenStore } from '../integrations/google-drive/drive-token-store';
import { BackupService } from './backup.service';
import { JsonCollectionRepository } from './json-collection-repository';
import { LocalBackupTarget } from './local/local-backup-target';
import { LocalDocumentStore } from './local/local-document-store';
import { LocalFileStore } from './local/local-file-store';
import type { BackupTarget, DocumentStore, Entity, FileStore, Repository, StorageStatus } from './storage.types';

/** Lets the auth module hand the teacher's Drive refresh token to the storage layer. */
export interface DriveConnection {
  isConnected(): Promise<boolean>;
  connect(refreshToken: string): Promise<void>;
}

/**
 * Composition point for persistence. Modules ask for `collection<T>(name)`
 * and `files`; they never know which driver is active.
 *
 * To add a SQL driver later: implement `Repository<T>` (and optionally
 * FileStore), add a branch in `createStorageProvider`, done.
 */
export class StorageProvider {
  private readonly repositories = new Map<string, JsonCollectionRepository<Entity>>();
  readonly backups: BackupService;

  constructor(
    private readonly documents: DocumentStore,
    readonly files: FileStore,
    backupTarget: BackupTarget,
    private readonly describe: () => Promise<StorageStatus>,
    private readonly setup: () => Promise<void>,
    readonly driveConnection: DriveConnection | null,
    retention: number,
    logger: Logger,
  ) {
    this.backups = new BackupService(documents, backupTarget, () => this.invalidateAll(), retention, logger);
  }

  collection<T extends Entity>(name: string): Repository<T> {
    let repository = this.repositories.get(name);
    if (!repository) {
      repository = new JsonCollectionRepository<Entity>(this.documents, name);
      this.repositories.set(name, repository);
    }
    return repository as unknown as Repository<T>;
  }

  /** Driver-specific initialisation (e.g. creating the Drive folder tree). */
  initialize(): Promise<void> {
    return this.setup();
  }

  status(): Promise<StorageStatus> {
    return this.describe();
  }

  invalidateAll(): void {
    for (const repository of this.repositories.values()) repository.invalidate();
  }
}

export function createStorageProvider(config: AppConfig, logger: Logger): StorageProvider {
  const { dataDir, driver, backupRetention } = config.storage;

  if (driver === 'local') {
    return new StorageProvider(
      new LocalDocumentStore(path.join(dataDir, 'database')),
      new LocalFileStore(path.join(dataDir, 'files')),
      new LocalBackupTarget(path.join(dataDir, 'backups')),
      async () => ({ driver: 'local', connected: true, location: dataDir }),
      async () => {},
      null,
      backupRetention,
      logger,
    );
  }

  const tokens = new DriveTokenStore(dataDir, config.storage.tokenEncryptionKey, config.storage.driveRefreshToken);
  const clients = new DriveClientProvider(config, tokens);
  const folders = new DriveFolderManager(clients, config.storage.driveRootFolderName);
  const documents = new DriveDocumentStore(clients, folders);

  const initialiseDrive = async () => {
    if (!(await clients.isConnected())) {
      logger.warn('Google Drive not connected yet – waiting for the teacher to sign in with Google.');
      return;
    }
    await folders.ensureStructure();
    logger.info('Google Drive storage ready', { root: config.storage.driveRootFolderName });
  };

  const connection: DriveConnection = {
    isConnected: () => clients.isConnected(),
    connect: async (refreshToken) => {
      await tokens.saveRefreshToken(refreshToken);
      clients.reset();
      folders.clearCache();
      documents.clearCache();
      provider.invalidateAll();
      await initialiseDrive();
    },
  };

  const provider: StorageProvider = new StorageProvider(
    documents,
    new DriveFileStore(clients, folders),
    new DriveBackupTarget(clients, folders),
    async () => {
      const connected = await clients.isConnected();
      return {
        driver: 'google-drive',
        connected,
        location: `My Drive/${config.storage.driveRootFolderName}`,
        message: connected ? undefined : 'Sign in as the teacher with Google to connect Drive storage.',
      };
    },
    initialiseDrive,
    connection,
    backupRetention,
    logger,
  );
  return provider;
}
