import { z } from 'zod';
import { isVisibleToStudent, toAudience, type Targeted } from '../../common/audience';
import { badRequest, notFound } from '../../common/errors';
import type { EventBus } from '../../common/events';
import { clearableText, formList, formText } from '../../common/form-data';
import type { AuthUser, BaseEntity, FileReference } from '../../common/types';
import { applyPatch, matchesSearch, newId, nowIso, sortByDesc } from '../../common/utils';
import type { FileFolder, FileStore, Repository } from '../../storage/storage.types';

export type ResourceType = 'pdf' | 'youtube' | 'link' | 'note' | 'presentation';

export interface Resource extends BaseEntity, Targeted {
  title: string;
  description?: string;
  type: ResourceType;
  topic?: string;
  lesson?: string;
  url?: string;
  youtubeVideoId?: string;
  file?: FileReference;
}

export const resourceInputSchema = z.object({
  title: z.string().trim().min(2).max(150),
  description: formText(2000),
  type: z.enum(['pdf', 'youtube', 'link', 'note', 'presentation']),
  topic: formText(80),
  lesson: formText(80),
  url: formText(1000).pipe(z.string().url().optional()),
  audience: z.enum(['all', 'selected']).default('all'),
  studentIds: formList.transform((ids) => ids ?? []),
});
export const resourceUpdateSchema = resourceInputSchema.partial().extend({
  description: clearableText(2000),
  topic: clearableText(80),
  lesson: clearableText(80),
  studentIds: formList,
});

export const listResourcesQuerySchema = z.object({
  search: z.string().optional(),
  type: z.enum(['pdf', 'youtube', 'link', 'note', 'presentation']).optional(),
  topic: z.string().optional(),
});

type ResourceInput = z.infer<typeof resourceInputSchema>;
type UploadedFile = { originalname: string; mimetype: string; buffer: Buffer };

const FILE_TYPES: ResourceType[] = ['pdf', 'note', 'presentation'];
const FOLDER_BY_TYPE: Partial<Record<ResourceType, FileFolder>> = {
  pdf: 'resources/pdfs',
  note: 'resources/notes',
  presentation: 'resources/notes',
};

/** Extracts the 11-character video id from any common YouTube URL format. */
export function extractYouTubeId(url: string): string | null {
  const match =
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([\w-]{11})(?:[?&#/]|$)/i.exec(url);
  return match ? match[1] : null;
}

/** Learning materials: uploaded documents, YouTube videos and external links. */
export class ResourceService {
  constructor(
    private readonly resources: Repository<Resource>,
    private readonly files: FileStore,
    private readonly events: EventBus,
  ) {}

  async list(user: AuthUser, query: z.infer<typeof listResourcesQuerySchema>) {
    const items = await this.resources.findMany(
      (resource) =>
        (user.role === 'teacher' || isVisibleToStudent(resource, user.userId)) &&
        (!query.type || resource.type === query.type) &&
        (!query.topic || resource.topic === query.topic) &&
        matchesSearch(query.search, resource.title, resource.description, resource.topic, resource.lesson),
    );
    const sorted = sortByDesc(items, (r) => r.createdAt);
    // Students don't need to see who else a resource was shared with.
    return user.role === 'teacher' ? sorted : sorted.map(({ studentIds: _ids, ...resource }) => ({ ...resource, studentIds: [] }));
  }

  async recentForStudent(studentId: string, limit: number) {
    const items = await this.resources.findMany((r) => isVisibleToStudent(r, studentId));
    return sortByDesc(items, (r) => r.createdAt).slice(0, limit);
  }

  async topics(user: AuthUser): Promise<string[]> {
    const items = await this.list(user, {});
    return [...new Set(items.map((r) => r.topic).filter((t): t is string => Boolean(t)))].sort();
  }

  async get(user: AuthUser, id: string): Promise<Resource> {
    const resource = await this.resources.findById(id);
    if (!resource || (user.role === 'student' && !isVisibleToStudent(resource, user.userId))) throw notFound('Resource');
    return resource;
  }

  async create(input: ResourceInput, file?: UploadedFile): Promise<Resource> {
    const details = this.validateContent(input.type, input.url, Boolean(file));
    const stored = file ? await this.storeFile(input.type, file) : undefined;
    const now = nowIso();
    const resource = await this.resources.insert({
      ...input,
      ...details,
      studentIds: input.audience === 'all' ? [] : input.studentIds,
      file: stored,
      id: newId(),
      createdAt: now,
      updatedAt: now,
    });
    this.events.emit('resource.shared', { resourceId: resource.id, title: resource.title, audience: toAudience(resource) });
    return resource;
  }

  async update(id: string, input: z.infer<typeof resourceUpdateSchema>, file?: UploadedFile): Promise<Resource> {
    const current = await this.resources.findById(id);
    if (!current) throw notFound('Resource');

    const type = input.type ?? current.type;
    const isFileType = FILE_TYPES.includes(type);
    const details = this.validateContent(type, input.url ?? current.url ?? undefined, Boolean(file) || (isFileType && Boolean(current.file)));
    const stored = file ? await this.storeFile(type, file) : undefined;
    // A resource switched to a link/YouTube type no longer keeps its file.
    const nextFile = isFileType ? (stored ?? current.file) : undefined;
    const audience = input.audience ?? current.audience;

    const updated = await this.resources.update(id, (resource) =>
      applyPatch(resource, {
        ...input,
        url: details.url ?? null,
        youtubeVideoId: details.youtubeVideoId ?? null,
        type,
        file: nextFile ?? null,
        audience,
        studentIds: audience === 'all' ? [] : (input.studentIds ?? resource.studentIds),
        updatedAt: nowIso(),
      }),
    );

    if (current.file && current.file.fileId !== nextFile?.fileId) {
      await this.files.delete(current.file.fileId).catch(() => undefined);
    }
    return updated;
  }

  async remove(id: string): Promise<void> {
    const resource = await this.resources.findById(id);
    if (!resource) throw notFound('Resource');
    await this.resources.delete(id);
    if (resource.file) await this.files.delete(resource.file.fileId).catch(() => undefined);
  }

  async download(user: AuthUser, id: string) {
    const resource = await this.get(user, id);
    if (!resource.file) throw badRequest('This resource has no downloadable file');
    return this.files.read(resource.file.fileId);
  }

  /** Validates type-specific requirements and derives YouTube metadata. */
  private validateContent(type: ResourceType, url: string | undefined, hasFile: boolean) {
    if (FILE_TYPES.includes(type)) {
      if (!hasFile && !url) throw badRequest('Upload a file (or provide a link) for this resource type');
      return { url, youtubeVideoId: undefined };
    }
    if (!url) throw badRequest('A URL is required for this resource type');
    if (type === 'youtube') {
      const youtubeVideoId = extractYouTubeId(url);
      if (!youtubeVideoId) throw badRequest('Not a valid YouTube video URL');
      return { url, youtubeVideoId };
    }
    return { url, youtubeVideoId: undefined };
  }

  private async storeFile(type: ResourceType, file: UploadedFile): Promise<FileReference> {
    const folder = FOLDER_BY_TYPE[type];
    if (!folder) throw badRequest('Files can only be attached to PDF, note or presentation resources');
    return this.files.save({ folder, name: file.originalname, mimeType: file.mimetype, data: file.buffer });
  }
}
