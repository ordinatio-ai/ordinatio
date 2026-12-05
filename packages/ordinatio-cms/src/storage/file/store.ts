// Where content files physically live. File storage only ever needs these
// four actions, so the same adapter works over a folder on disk, memory, or
// any other place a host can read and write named text files.

/** Folder and file names are single path segments chosen by the adapter; a store never receives a caller's text as a path. */
export interface CmsFileStore {
  /** Names of the files in `folder`; empty when the folder does not exist. */
  list(folder: string): Promise<string[]>;
  /** The text of a file, or null when it does not exist. */
  read(folder: string, name: string): Promise<string | null>;
  /** Create or replace a file, completely or not at all: a failed write must leave the previous content in place. */
  write(folder: string, name: string, text: string): Promise<void>;
  /** Delete a file; deleting one that is already gone is not an error. */
  remove(folder: string, name: string): Promise<void>;
}

/** Files held in memory: for tests, previews, and anywhere content should not outlive the process. */
export function memoryFileStore(initial: Record<string, string> = {}): CmsFileStore & { snapshot(): Record<string, string> } {
  const files = new Map(Object.entries(initial));
  const key = (folder: string, name: string) => `${folder}/${name}`;
  return {
    async list(folder) {
      const prefix = `${folder}/`;
      return [...files.keys()].filter(path => path.startsWith(prefix)).map(path => path.slice(prefix.length));
    },
    async read(folder, name) {
      return files.get(key(folder, name)) ?? null;
    },
    async write(folder, name, text) {
      files.set(key(folder, name), text);
    },
    async remove(folder, name) {
      files.delete(key(folder, name));
    },
    snapshot() {
      return Object.fromEntries([...files.entries()].sort(([a], [b]) => (a < b ? -1 : 1)));
    },
  };
}

/**
 * The part of Node's `fs/promises` a folder store uses. The host passes the
 * module in, which keeps this package free of Node-only imports.
 */
export interface FileSystemLike {
  readdir(path: string): Promise<string[]>;
  readFile(path: string, encoding: 'utf8'): Promise<string>;
  writeFile(path: string, text: string, encoding: 'utf8'): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  mkdir(path: string, options: { recursive: true }): Promise<unknown>;
  rm(path: string, options: { force: true }): Promise<void>;
}

function isMissing(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'ENOENT';
}

/**
 * Content kept as files under `directory`, one folder per table:
 *
 *   import * as fs from 'node:fs/promises';
 *   const storage = createFileStorage(folderFileStore(fs, './content'));
 */
export function folderFileStore(fs: FileSystemLike, directory: string): CmsFileStore {
  // An empty name would resolve to the root of the disk.
  if (directory.trim() === '') throw new Error('folderFileStore needs the directory to keep content in');
  const root = directory.replace(/[\\/]+$/, '');
  const folderPath = (folder: string) => `${root}/${folder}`;
  const filePath = (folder: string, name: string) => `${root}/${folder}/${name}`;
  return {
    async list(folder) {
      try {
        return await fs.readdir(folderPath(folder));
      } catch (error) {
        if (isMissing(error)) return [];
        throw error;
      }
    },
    async read(folder, name) {
      try {
        return await fs.readFile(filePath(folder, name), 'utf8');
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    },
    async write(folder, name, text) {
      await fs.mkdir(folderPath(folder), { recursive: true });
      // Written beside the target and moved into place, so a reader never
      // sees a half-written file and a failed write leaves the old one.
      const temporary = filePath(folder, `.${name}.writing`);
      try {
        await fs.writeFile(temporary, text, 'utf8');
        await fs.rename(temporary, filePath(folder, name));
      } catch (error) {
        await fs.rm(temporary, { force: true });
        throw error;
      }
    },
    async remove(folder, name) {
      await fs.rm(filePath(folder, name), { force: true });
    },
  };
}
