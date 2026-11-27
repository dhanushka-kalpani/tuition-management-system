/**
 * Minimal promise-based mutex.
 *
 * Used by the JSON collection repositories to serialise read-modify-write
 * cycles on the same collection file, so two concurrent requests can never
 * overwrite each other's changes within this process.
 */
export class Mutex {
  private tail: Promise<void> = Promise.resolve();

  async runExclusive<T>(task: () => Promise<T>): Promise<T> {
    let release!: () => void;
    const next = new Promise<void>((resolve) => (release = resolve));
    const previous = this.tail;
    this.tail = previous.then(() => next);
    await previous;
    try {
      return await task();
    } finally {
      release();
    }
  }
}
