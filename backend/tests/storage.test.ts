import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { VersionConflictError } from '../src/common/errors';
import { silentLogger } from '../src/common/logger';
import { DriveBackupTarget } from '../src/integrations/google-drive/drive-backup-target';
import { DriveDocumentStore } from '../src/integrations/google-drive/drive-document-store';
import { DriveFileStore } from '../src/integrations/google-drive/drive-file-store';
import { DriveFolderManager } from '../src/integrations/google-drive/drive-folder-manager';
import { DriveTokenStore } from '../src/integrations/google-drive/drive-token-store';
import { BackupService } from '../src/storage/backup.service';
import { JsonCollectionRepository } from '../src/storage/json-collection-repository';
import { LocalBackupTarget } from '../src/storage/local/local-backup-target';
import { LocalDocumentStore } from '../src/storage/local/local-document-store';
import { LocalFileStore } from '../src/storage/local/local-file-store';
import type { DocumentStore } from '../src/storage/storage.types';
import { FakeDrive } from './fake-drive';

interface Item {
  id: string;
  value: number;
}

const streamToString = async (stream: NodeJS.ReadableStream) => {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString();
};

/** The same contract must hold for every DocumentStore implementation. */
function repositoryContract(name: string, makeStore: () => { store: DocumentStore; cleanup?: () => void }) {
  describe(`JsonCollectionRepository on ${name}`, () => {
    let store: DocumentStore;
    let cleanup: (() => void) | undefined;
    let repo: JsonCollectionRepository<Item>;

    beforeEach(() => {
      ({ store, cleanup } = makeStore());
      repo = new JsonCollectionRepository<Item>(store, 'items');
    });
    afterEach(() => cleanup?.());

    it('performs CRUD and persists across repository instances', async () => {
      await repo.insert({ id: 'a', value: 1 });
      await repo.insertMany([{ id: 'b', value: 2 }, { id: 'c', value: 3 }]);
      await repo.update('a', { value: 10 });
      await repo.update('b', (item) => ({ ...item, value: item.value * 100 }));
      expect(await repo.delete('c')).toBe(true);
      expect(await repo.delete('missing')).toBe(false);

      const fresh = new JsonCollectionRepository<Item>(store, 'items');
      expect(await fresh.findAll()).toEqual([{ id: 'a', value: 10 }, { id: 'b', value: 200 }]);
      expect(await fresh.count((i) => i.value > 50)).toBe(1);
    });

    it('throws NotFound when updating a missing record', async () => {
      await expect(repo.update('nope', { value: 1 })).rejects.toMatchObject({ statusCode: 404 });
    });

    it('never loses concurrent writes', async () => {
      await Promise.all(Array.from({ length: 25 }, (_, i) => repo.insert({ id: `item-${i}`, value: i })));
      const fresh = new JsonCollectionRepository<Item>(store, 'items');
      expect(await fresh.count()).toBe(25);
    });

    it('returns copies so callers cannot mutate the cache', async () => {
      await repo.insert({ id: 'a', value: 1 });
      const item = (await repo.findById('a'))!;
      item.value = 999;
      expect((await repo.findById('a'))!.value).toBe(1);
    });

    it('updates many records in a single write', async () => {
      await repo.insertMany([{ id: 'a', value: 1 }, { id: 'b', value: 2 }, { id: 'c', value: 3 }]);
      expect(await repo.updateMany((i) => i.value >= 2, { value: 0 })).toBe(2);
      expect((await repo.findAll()).map((i) => i.value)).toEqual([1, 0, 0]);
    });

    it('detects external modification and retries on fresh data', async () => {
      await repo.insert({ id: 'a', value: 1 });
      // Another writer (e.g. a second process) changes the document behind our cached copy.
      const other = new JsonCollectionRepository<Item>(store, 'items');
      await other.insert({ id: 'external', value: 42 });

      await repo.insert({ id: 'b', value: 2 }); // must not overwrite "external"
      const ids = (await new JsonCollectionRepository<Item>(store, 'items').findAll()).map((i) => i.id).sort();
      expect(ids).toEqual(['a', 'b', 'external']);
    });

    it('rejects writes based on a stale version', async () => {
      await store.write('doc', { n: 1 }, null);
      const current = await store.read('doc');
      await store.write('doc', { n: 2 }, current!.version);
      await expect(store.write('doc', { n: 3 }, current!.version)).rejects.toBeInstanceOf(VersionConflictError);
      await expect(store.write('doc', { n: 3 }, null)).rejects.toBeInstanceOf(VersionConflictError);
    });
  });
}

repositoryContract('LocalDocumentStore', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'tms-store-'));
  return { store: new LocalDocumentStore(dir), cleanup: () => rmSync(dir, { recursive: true, force: true }) };
});

repositoryContract('DriveDocumentStore (fake Drive API)', () => {
  const drive = new FakeDrive();
  const clients = drive.asClientProvider();
  return { store: new DriveDocumentStore(clients, new DriveFolderManager(clients, 'TuitionManagement')) };
});

describe('Google Drive integration', () => {
  let drive: FakeDrive;
  let folders: DriveFolderManager;

  beforeEach(() => {
    drive = new FakeDrive();
    folders = new DriveFolderManager(drive.asClientProvider(), 'TuitionManagement');
  });

  it('creates the complete folder structure once, even under concurrent calls', async () => {
    await Promise.all([folders.ensureStructure(), folders.ensureStructure(), folders.folderId('database')]);
    const names = drive.folderNames();
    expect(names.filter((n) => n === 'TuitionManagement')).toHaveLength(1);
    expect(names).toEqual(
      expect.arrayContaining(['Database', 'Resources', 'PDFs', 'Videos', 'Notes', 'Assignments', 'Submissions', 'Reports', 'Academic', 'Attendance', 'Financial', 'Backups']),
    );
    // Second run reuses the cache instead of calling the API
    const callsBefore = drive.calls;
    await folders.ensureStructure();
    expect(drive.calls).toBe(callsBefore);
  });

  it('reuses an existing folder tree after a restart', async () => {
    await folders.ensureStructure();
    const countBefore = drive.folderNames().length;
    await new DriveFolderManager(drive.asClientProvider(), 'TuitionManagement').ensureStructure();
    expect(drive.folderNames()).toHaveLength(countBefore);
  });

  it('stores files in the mapped folder, streams them back and trashes on delete', async () => {
    const files = new DriveFileStore(drive.asClientProvider(), folders);
    const stored = await files.save({ folder: 'resources/pdfs', name: 'notes.pdf', mimeType: 'application/pdf', data: Buffer.from('pdf-bytes') });
    const pdfFolder = await folders.folderId('resources/pdfs');
    expect(drive.store.get(stored.fileId)!.parents).toEqual([pdfFolder]);

    const content = await files.read(stored.fileId);
    expect(content).toMatchObject({ name: 'notes.pdf', mimeType: 'application/pdf' });
    expect(await streamToString(content.stream)).toBe('pdf-bytes');

    await files.delete(stored.fileId);
    expect(drive.store.get(stored.fileId)!.trashed).toBe(true);
    await expect(files.read(stored.fileId)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('detects edits made to a database file outside the app', async () => {
    const store = new DriveDocumentStore(drive.asClientProvider(), folders);
    const repo = new JsonCollectionRepository<Item>(store, 'items');
    await repo.insert({ id: 'a', value: 1 });
    drive.touch('items.json', JSON.stringify({ schemaVersion: 1, collection: 'items', updatedAt: '', items: [{ id: 'z', value: 26 }] }));
    await repo.insert({ id: 'b', value: 2 });
    expect((await new JsonCollectionRepository<Item>(store, 'items').findAll()).map((i) => i.id)).toEqual(['z', 'b']);
  });

  it('backs up and restores every collection through the Backups folder', async () => {
    const store = new DriveDocumentStore(drive.asClientProvider(), folders);
    const repo = new JsonCollectionRepository<Item>(store, 'items');
    const backups = new BackupService(store, new DriveBackupTarget(drive.asClientProvider(), folders), () => repo.invalidate(), 5, silentLogger);

    await repo.insert({ id: 'keep', value: 1 });
    const backup = await backups.createBackup();
    await repo.insert({ id: 'mistake', value: 2 });

    await backups.restoreBackup(backup.id);
    expect((await repo.findAll()).map((i) => i.id)).toEqual(['keep']);
    // A safety backup was taken before restoring
    expect((await backups.listBackups()).some((b) => b.name.includes('pre-restore'))).toBe(true);
  });

  it('refuses to restore files that are not in the Backups folder', async () => {
    const target = new DriveBackupTarget(drive.asClientProvider(), folders);
    const files = new DriveFileStore(drive.asClientProvider(), folders);
    const other = await files.save({ folder: 'resources/notes', name: 'x.json', mimeType: 'application/json', data: Buffer.from('{}') });
    await expect(target.loadBundle(other.fileId)).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('Local storage', () => {
  let dir: string;
  beforeEach(() => (dir = mkdtempSync(path.join(os.tmpdir(), 'tms-local-'))));
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('round-trips files and rejects crafted ids', async () => {
    const files = new LocalFileStore(dir);
    const stored = await files.save({ folder: 'reports/academic', name: 'report.pdf', mimeType: 'application/pdf', data: Buffer.from('abc') });
    expect(await streamToString((await files.read(stored.fileId)).stream)).toBe('abc');
    await expect(files.read('../../etc/passwd')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('keeps only the configured number of backups', async () => {
    const store = new LocalDocumentStore(path.join(dir, 'db'));
    await store.write('items', { items: [] });
    const backups = new BackupService(store, new LocalBackupTarget(path.join(dir, 'backups')), () => {}, 2, silentLogger);
    for (let i = 0; i < 4; i++) {
      await backups.createBackup();
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    expect(await backups.listBackups()).toHaveLength(2);
  });

  it('encrypts the Drive refresh token at rest', async () => {
    const tokens = new DriveTokenStore(dir, 'encryption-secret-that-is-long-enough-123');
    await tokens.saveRefreshToken('1//refresh-token-value');
    const { readFileSync } = await import('node:fs');
    expect(readFileSync(path.join(dir, 'secrets', 'drive-token.enc'), 'utf8')).not.toContain('refresh-token-value');
    expect(await new DriveTokenStore(dir, 'encryption-secret-that-is-long-enough-123').getRefreshToken()).toBe('1//refresh-token-value');
    // Wrong key → treated as not connected rather than crashing
    expect(await new DriveTokenStore(dir, 'a-different-secret-that-is-long-enough-1').getRefreshToken()).toBeNull();
  });
});
