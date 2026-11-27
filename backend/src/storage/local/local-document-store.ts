import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { VersionConflictError } from '../../common/errors';
import type { DocumentStore, VersionedDocument } from '../storage.types';

const SAFE_NAME = /^[a-z0-9-]+$/;

/**
 * Stores each collection as `<dir>/<name>.json`.
 * Versions are content hashes; writes go to a temp file then are renamed so a
 * crash mid-write can never leave a half-written document.
 */
export class LocalDocumentStore implements DocumentStore {
  constructor(private readonly directory: string) {}

  async read<T>(name: string): Promise<VersionedDocument<T> | null> {
    const raw = await this.readRaw(name);
    if (raw === null) return null;
    return { data: JSON.parse(raw) as T, version: hash(raw) };
  }

  async write<T>(name: string, data: T, expectedVersion?: string | null): Promise<string> {
    if (expectedVersion !== undefined) {
      const currentRaw = await this.readRaw(name);
      const currentVersion = currentRaw === null ? null : hash(currentRaw);
      if (currentVersion !== expectedVersion) throw new VersionConflictError(name);
    }
    const content = JSON.stringify(data, null, 2);
    await fs.mkdir(this.directory, { recursive: true });
    const target = this.filePath(name);
    const temp = `${target}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(temp, content, 'utf8');
    await fs.rename(temp, target);
    return hash(content);
  }

  async list(): Promise<string[]> {
    try {
      const entries = await fs.readdir(this.directory);
      return entries.filter((file) => file.endsWith('.json')).map((file) => file.slice(0, -'.json'.length));
    } catch {
      return [];
    }
  }

  private async readRaw(name: string): Promise<string | null> {
    try {
      return await fs.readFile(this.filePath(name), 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  private filePath(name: string): string {
    if (!SAFE_NAME.test(name)) throw new Error(`Invalid document name: ${name}`);
    return path.join(this.directory, `${name}.json`);
  }
}

const hash = (content: string): string => createHash('sha1').update(content).digest('hex');
