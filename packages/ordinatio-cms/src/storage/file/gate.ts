// Keeps operations on one file storage from tripping over each other.
// Writes and transactions run one at a time. Reads never wait for a
// transaction to finish, only for the brief moment its files are being
// written, so a read sees content from before or after a write and never
// half of it.

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../../errors';

export class Gate {
  private tail: Promise<void> = Promise.resolve();
  private readers = 0;
  private writing: Promise<void> | null = null;
  private whenNoReaders: (() => void) | null = null;

  constructor(private readonly waitMs: number) {}

  /** Run `work` alone. Gives up with CMS_367 after waiting `waitMs` for its turn. */
  async exclusive<T>(work: () => Promise<T>): Promise<T> {
    const previous = this.tail;
    let release!: () => void;
    const mine = new Promise<void>(resolve => {
      release = resolve;
    });
    this.tail = previous.then(() => mine);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<false>(resolve => {
      timer = setTimeout(() => resolve(false), this.waitMs);
    });
    const myTurn = await Promise.race([previous.then(() => true as const), timedOut]);
    clearTimeout(timer);
    if (!myTurn) {
      release();
      throw new ModuleError(cmsError('CMS_367', { waitedMs: this.waitMs }));
    }
    try {
      return await work();
    } finally {
      release();
    }
  }

  /** Run a read, holding off only while files are mid-write. */
  async read<T>(work: () => Promise<T>): Promise<T> {
    while (this.writing) await this.writing;
    this.readers += 1;
    try {
      return await work();
    } finally {
      this.readers -= 1;
      if (this.readers === 0) this.whenNoReaders?.();
    }
  }

  /** Write files once every read already under way has finished; new reads wait until the write is done. */
  async write(work: () => Promise<void>): Promise<void> {
    let done!: () => void;
    this.writing = new Promise<void>(resolve => {
      done = resolve;
    });
    try {
      if (this.readers > 0) {
        await new Promise<void>(resolve => {
          this.whenNoReaders = resolve;
        });
      }
      await work();
    } finally {
      this.writing = null;
      this.whenNoReaders = null;
      done();
    }
  }
}
