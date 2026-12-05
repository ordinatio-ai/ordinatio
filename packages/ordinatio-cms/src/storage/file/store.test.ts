import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { folderFileStore, memoryFileStore, type CmsFileStore } from './store';

const directory = mkdtempSync(join(tmpdir(), 'cms-store-'));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

const stores: Array<[string, () => CmsFileStore]> = [
  ['in memory', () => memoryFileStore()],
  ['in a folder', () => folderFileStore(fs, join(directory, `shared-${Math.random().toString(36).slice(2)}`))],
];

describe.each(stores)('a file store %s', (_name, make) => {
  it('lists nothing and reads nothing where nothing was written', async () => {
    const store = make();
    expect(await store.list('cmsView')).toEqual([]);
    expect(await store.read('cmsView', 'a.json')).toBeNull();
    await expect(store.remove('cmsView', 'a.json')).resolves.toBeUndefined();
  });

  it('writes, replaces, lists per folder, and removes', async () => {
    const store = make();
    await store.write('cmsView', 'a.json', 'one');
    await store.write('cmsView', 'b.json', 'two');
    await store.write('cmsViewSlot', 'a.json', 'slot');
    await store.write('cmsView', 'a.json', 'one again');
    expect((await store.list('cmsView')).sort()).toEqual(['a.json', 'b.json']);
    expect(await store.list('cmsViewSlot')).toEqual(['a.json']);
    expect(await store.read('cmsView', 'a.json')).toBe('one again');
    await store.remove('cmsView', 'a.json');
    expect(await store.list('cmsView')).toEqual(['b.json']);
    expect(await store.read('cmsViewSlot', 'a.json')).toBe('slot');
  });
});

describe('the folder store on disk', () => {
  const root = join(directory, 'site');
  const store = folderFileStore(fs, `${root}/`);

  it('keeps one folder per table and leaves no working files behind', async () => {
    await store.write('cmsView', 'home.json', '{"id":"home"}\n');
    expect(readFileSync(join(root, 'cmsView', 'home.json'), 'utf8')).toBe('{"id":"home"}\n');
    expect(readdirSync(join(root, 'cmsView'))).toEqual(['home.json']);
  });

  it('sees a file a person put there by hand', async () => {
    writeFileSync(join(root, 'cmsView', 'manual.json'), '{}');
    expect((await store.list('cmsView')).sort()).toEqual(['home.json', 'manual.json']);
    expect(await store.read('cmsView', 'manual.json')).toBe('{}');
  });

  it('leaves the old file and no working file when a write fails', async () => {
    const broken = folderFileStore({ ...fs, rename: () => Promise.reject(new Error('rename failed')) }, root);
    await expect(broken.write('cmsView', 'home.json', 'new')).rejects.toThrow('rename failed');
    expect(readFileSync(join(root, 'cmsView', 'home.json'), 'utf8')).toBe('{"id":"home"}\n');
    expect(readdirSync(join(root, 'cmsView')).sort()).toEqual(['home.json', 'manual.json']);
  });

  it('refuses to be given no directory', () => {
    expect(() => folderFileStore(fs, '')).toThrow(/needs the directory/);
    expect(() => folderFileStore(fs, '  ')).toThrow(/needs the directory/);
  });

  it('passes on a failure that is not simply a missing file', async () => {
    const broken = folderFileStore(
      { ...fs, readdir: () => Promise.reject(Object.assign(new Error('denied'), { code: 'EACCES' })), readFile: () => Promise.reject(Object.assign(new Error('denied'), { code: 'EACCES' })) },
      root,
    );
    await expect(broken.list('cmsView')).rejects.toThrow('denied');
    await expect(broken.read('cmsView', 'home.json')).rejects.toThrow('denied');
  });
});

describe('the memory store', () => {
  it('starts from given files and reports its contents in a fixed order', async () => {
    const store = memoryFileStore({ 'cmsView/b.json': 'b' });
    await store.write('cmsView', 'a.json', 'a');
    expect(store.snapshot()).toEqual({ 'cmsView/a.json': 'a', 'cmsView/b.json': 'b' });
    expect(Object.keys(store.snapshot())).toEqual(['cmsView/a.json', 'cmsView/b.json']);
  });
});
