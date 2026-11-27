import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import type { DriveClientProvider } from '../src/integrations/google-drive/drive-client';

interface FakeFile {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  content: Buffer;
  version: number;
  trashed: boolean;
  createdTime: string;
}

async function toBuffer(body: unknown): Promise<Buffer> {
  if (!body) return Buffer.alloc(0);
  const chunks: Buffer[] = [];
  for await (const chunk of body as Readable) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

/**
 * In-memory stand-in for the subset of the Drive v3 `files` API used by the
 * Drive storage adapters. It understands the query shapes those adapters
 * send (name / parent / mimeType / trashed) and bumps `version` on every change.
 */
export class FakeDrive {
  readonly store = new Map<string, FakeFile>();
  calls = 0;

  files = {
    list: async ({ q }: { q: string }) => {
      this.calls++;
      const name = /name='((?:[^'\\]|\\.)*)'/.exec(q)?.[1]?.replace(/\\'/g, "'");
      const parent = /'([^']+)' in parents/.exec(q)?.[1];
      const mimeType = /mimeType='([^']+)'/.exec(q)?.[1];
      const files = [...this.store.values()].filter(
        (f) => !f.trashed && (!name || f.name === name) && (!parent || f.parents.includes(parent)) && (!mimeType || f.mimeType === mimeType),
      );
      return { data: { files: files.map((f) => this.metadata(f)) } };
    },
    get: async ({ fileId, alt }: { fileId: string; alt?: string }, options?: { responseType?: string }) => {
      this.calls++;
      const file = this.store.get(fileId);
      if (!file) throw Object.assign(new Error('File not found'), { code: 404 });
      if (alt === 'media') {
        return { data: options?.responseType === 'stream' ? Readable.from([file.content]) : file.content.buffer.slice(file.content.byteOffset, file.content.byteOffset + file.content.length) };
      }
      return { data: this.metadata(file) };
    },
    create: async ({ requestBody, media }: { requestBody: { name: string; mimeType?: string; parents?: string[] }; media?: { mimeType: string; body: unknown } }) => {
      this.calls++;
      const file: FakeFile = {
        id: randomUUID(),
        name: requestBody.name,
        mimeType: requestBody.mimeType ?? media?.mimeType ?? 'application/octet-stream',
        parents: requestBody.parents ?? ['root'],
        content: await toBuffer(media?.body),
        version: 1,
        trashed: false,
        createdTime: new Date().toISOString(),
      };
      this.store.set(file.id, file);
      return { data: this.metadata(file) };
    },
    update: async ({ fileId, media, requestBody }: { fileId: string; media?: { body: unknown }; requestBody?: { trashed?: boolean } }) => {
      this.calls++;
      const file = this.store.get(fileId);
      if (!file) throw Object.assign(new Error('File not found'), { code: 404 });
      if (media) file.content = await toBuffer(media.body);
      if (requestBody?.trashed !== undefined) file.trashed = requestBody.trashed;
      file.version += 1;
      return { data: this.metadata(file) };
    },
    delete: async ({ fileId }: { fileId: string }) => {
      this.calls++;
      this.store.delete(fileId);
      return { data: {} };
    },
  };

  /** Simulates someone editing a file outside the app (bumps its version). */
  touch(name: string, content: string): void {
    const file = [...this.store.values()].find((f) => f.name === name);
    if (!file) throw new Error(`No file named ${name}`);
    file.content = Buffer.from(content);
    file.version += 1;
  }

  folderNames(): string[] {
    return [...this.store.values()].filter((f) => f.mimeType === 'application/vnd.google-apps.folder').map((f) => f.name).sort();
  }

  asClientProvider(): DriveClientProvider {
    return { getClient: async () => this, isConnected: async () => true, reset: () => {} } as unknown as DriveClientProvider;
  }

  private metadata(file: FakeFile) {
    return {
      id: file.id,
      name: file.name,
      mimeType: file.mimeType,
      parents: file.parents,
      size: String(file.content.length),
      version: String(file.version),
      trashed: file.trashed,
      createdTime: file.createdTime,
    };
  }
}
