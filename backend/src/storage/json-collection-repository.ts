import { notFound, VersionConflictError } from '../common/errors';
import { Mutex } from '../common/mutex';
import type { DocumentStore, Entity, Repository } from './storage.types';

/** On-disk/Drive format of a collection document. */
interface CollectionDocument<T> {
  schemaVersion: 1;
  collection: string;
  updatedAt: string;
  items: T[];
}

const MAX_WRITE_ATTEMPTS = 3;

/**
 * Repository that keeps an entire collection in one JSON document.
 *
 * Why this design: Google Drive is file storage, not a database. To make it
 * safe enough for a single-teacher application we:
 *  1. Serialise all writes to a collection through a per-collection mutex
 *     (no lost updates inside this process).
 *  2. Use optimistic concurrency: every write states the version it was based
 *     on; if the document changed underneath (e.g. edited elsewhere), the
 *     store rejects it and we reload and re-apply the change.
 *  3. Cache the collection in memory after the first load so reads do not hit
 *     the network. All writes go straight through to storage.
 *
 * Callers always receive deep copies, so mutating a returned object never
 * changes the cache by accident.
 */
export class JsonCollectionRepository<T extends Entity> implements Repository<T> {
  private cache: { items: T[]; version: string | null } | null = null;
  private readonly mutex = new Mutex();

  constructor(
    private readonly store: DocumentStore,
    readonly collectionName: string,
  ) {}

  /** Drops the in-memory copy; the next access reloads from storage (used after a backup restore). */
  invalidate(): void {
    this.cache = null;
  }

  async findAll(): Promise<T[]> {
    return structuredClone(await this.items());
  }

  async findMany(predicate: (item: T) => boolean): Promise<T[]> {
    return structuredClone((await this.items()).filter(predicate));
  }

  async findOne(predicate: (item: T) => boolean): Promise<T | null> {
    const found = (await this.items()).find(predicate);
    return found ? structuredClone(found) : null;
  }

  async findById(id: string): Promise<T | null> {
    return this.findOne((item) => item.id === id);
  }

  async count(predicate?: (item: T) => boolean): Promise<number> {
    const items = await this.items();
    return predicate ? items.filter(predicate).length : items.length;
  }

  async insert(item: T): Promise<T> {
    await this.mutate((items) => [...items, item]);
    return structuredClone(item);
  }

  async insertMany(newItems: T[]): Promise<T[]> {
    if (newItems.length === 0) return [];
    await this.mutate((items) => [...items, ...newItems]);
    return structuredClone(newItems);
  }

  async update(id: string, changes: Partial<T> | ((current: T) => T)): Promise<T> {
    let updated: T | undefined;
    await this.mutate((items) => {
      const index = items.findIndex((item) => item.id === id);
      if (index === -1) throw notFound(this.entityLabel());
      const current = items[index];
      updated = typeof changes === 'function' ? changes(structuredClone(current)) : { ...current, ...changes, id };
      const next = [...items];
      next[index] = updated;
      return next;
    });
    return structuredClone(updated as T);
  }

  async updateMany(predicate: (item: T) => boolean, changes: Partial<T> | ((current: T) => T)): Promise<number> {
    let changed = 0;
    await this.mutate((items) => {
      changed = 0;
      const next = items.map((item) => {
        if (!predicate(item)) return item;
        changed++;
        return typeof changes === 'function' ? changes(item) : { ...item, ...changes, id: item.id };
      });
      return changed > 0 ? next : items;
    });
    return changed;
  }

  async delete(id: string): Promise<boolean> {
    return (await this.deleteMany((item) => item.id === id)) > 0;
  }

  async deleteMany(predicate: (item: T) => boolean): Promise<number> {
    let removed = 0;
    await this.mutate((items) => {
      const kept = items.filter((item) => !predicate(item));
      removed = items.length - kept.length;
      return removed > 0 ? kept : items;
    });
    return removed;
  }

  private async items(): Promise<T[]> {
    if (!this.cache) {
      await this.mutex.runExclusive(() => this.load());
    }
    return this.cache!.items;
  }

  private async load(): Promise<void> {
    if (this.cache) return;
    const document = await this.store.read<CollectionDocument<T>>(this.collectionName);
    this.cache = document
      ? { items: document.data.items ?? [], version: document.version }
      : { items: [], version: null };
  }

  /**
   * Read-modify-write under the collection lock. On a version conflict the
   * cache is refreshed from storage and the mutation re-applied to fresh data.
   */
  private async mutate(mutation: (items: T[]) => T[]): Promise<void> {
    await this.mutex.runExclusive(async () => {
      for (let attempt = 1; attempt <= MAX_WRITE_ATTEMPTS; attempt++) {
        await this.load();
        const { items, version } = this.cache!;
        const nextItems = mutation(structuredClone(items));
        if (nextItems === items) return; // no-op mutation
        const document: CollectionDocument<T> = {
          schemaVersion: 1,
          collection: this.collectionName,
          updatedAt: new Date().toISOString(),
          items: nextItems,
        };
        try {
          const newVersion = await this.store.write(this.collectionName, document, version);
          this.cache = { items: nextItems, version: newVersion };
          return;
        } catch (error) {
          if (!(error instanceof VersionConflictError) || attempt === MAX_WRITE_ATTEMPTS) throw error;
          this.cache = null; // stale – reload and retry
        }
      }
    });
  }

  private entityLabel(): string {
    const singular = this.collectionName.replace(/s$/, '');
    return singular.charAt(0).toUpperCase() + singular.slice(1);
  }
}
