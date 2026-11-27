import { Mutex } from '../../common/mutex';
import type { FileFolder } from '../../storage/storage.types';
import { DriveClientProvider, escapeQuery, FOLDER_MIME_TYPE } from './drive-client';

/**
 * Creates and resolves the application's folder tree in the teacher's Drive:
 *
 *   TuitionManagement/
 *     Database/            collection JSON documents
 *     Resources/PDFs, Videos, Notes
 *     Assignments/Attachments, Submissions
 *     Messages/Attachments
 *     Students/Avatars
 *     Reports/Academic, Attendance, Financial
 *     Backups/
 *
 * Folder ids are cached after the first lookup. Lookups are serialised so
 * concurrent first requests cannot create duplicate folders.
 */
export const DRIVE_FOLDER_PATHS: Record<FileFolder | 'database' | 'backups', string[]> = {
  database: ['Database'],
  backups: ['Backups'],
  'resources/pdfs': ['Resources', 'PDFs'],
  'resources/videos': ['Resources', 'Videos'],
  'resources/notes': ['Resources', 'Notes'],
  'assignments/attachments': ['Assignments', 'Attachments'],
  'assignments/submissions': ['Assignments', 'Submissions'],
  'messages/attachments': ['Messages', 'Attachments'],
  'students/avatars': ['Students', 'Avatars'],
  'reports/academic': ['Reports', 'Academic'],
  'reports/attendance': ['Reports', 'Attendance'],
  'reports/financial': ['Reports', 'Financial'],
};

export class DriveFolderManager {
  private readonly folderIds = new Map<string, string>();
  private readonly mutex = new Mutex();

  constructor(
    private readonly clients: DriveClientProvider,
    private readonly rootFolderName: string,
  ) {}

  /** Creates the whole folder tree. Safe to call repeatedly. */
  async ensureStructure(): Promise<void> {
    for (const segments of Object.values(DRIVE_FOLDER_PATHS)) {
      await this.resolve(segments);
    }
  }

  folderId(folder: keyof typeof DRIVE_FOLDER_PATHS): Promise<string> {
    return this.resolve(DRIVE_FOLDER_PATHS[folder]);
  }

  clearCache(): void {
    this.folderIds.clear();
  }

  private resolve(segments: string[]): Promise<string> {
    const fullPath = [this.rootFolderName, ...segments];
    const cacheKey = fullPath.join('/');
    const cached = this.folderIds.get(cacheKey);
    if (cached) return Promise.resolve(cached);

    return this.mutex.runExclusive(async () => {
      let parentId = 'root';
      for (let depth = 0; depth < fullPath.length; depth++) {
        const key = fullPath.slice(0, depth + 1).join('/');
        let id = this.folderIds.get(key);
        if (!id) {
          id = await this.findOrCreateFolder(fullPath[depth], parentId);
          this.folderIds.set(key, id);
        }
        parentId = id;
      }
      return parentId;
    });
  }

  private async findOrCreateFolder(name: string, parentId: string): Promise<string> {
    const drive = await this.clients.getClient();
    const existing = await drive.files.list({
      q: `name='${escapeQuery(name)}' and '${parentId}' in parents and mimeType='${FOLDER_MIME_TYPE}' and trashed=false`,
      fields: 'files(id)',
      spaces: 'drive',
      pageSize: 1,
    });
    const found = existing.data.files?.[0]?.id;
    if (found) return found;

    const created = await drive.files.create({
      requestBody: { name, mimeType: FOLDER_MIME_TYPE, parents: [parentId] },
      fields: 'id',
    });
    return created.data.id!;
  }
}
