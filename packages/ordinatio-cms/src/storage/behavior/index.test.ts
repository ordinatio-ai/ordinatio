import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createFileStorage } from '../file/storage';
import { folderFileStore, memoryFileStore } from '../file/store';
import { CMS_STORAGE_BEHAVIOR } from './index';

describe('the shared storage behaviour, on file storage', () => {
  const directory = mkdtempSync(join(tmpdir(), 'cms-behaviour-'));
  afterAll(() => rmSync(directory, { recursive: true, force: true }));

  it('is a real list, with every case named once', () => {
    const names = CMS_STORAGE_BEHAVIOR.map(behaviour => behaviour.name);
    expect(names.length).toBe(28);
    expect(new Set(names).size).toBe(names.length);
  });

  describe('kept in memory', () => {
    const storage = createFileStorage(memoryFileStore());
    for (const behaviour of CMS_STORAGE_BEHAVIOR) {
      it(behaviour.name, () => expect(behaviour.run(storage)).resolves.toBeUndefined());
    }
  });

  describe('kept in a folder on disk', () => {
    const storage = createFileStorage(folderFileStore(fs, directory));
    for (const behaviour of CMS_STORAGE_BEHAVIOR) {
      it(behaviour.name, () => expect(behaviour.run(storage)).resolves.toBeUndefined());
    }

    it('really wrote its rows as files in that folder', () => {
      expect(readdirSync(directory)).toEqual(expect.arrayContaining(['cmsView', 'cmsViewSlot', 'cmsArtifact', 'cmsSectionPreset']));
      expect(readdirSync(join(directory, 'cmsView')).every(name => name.endsWith('.json'))).toBe(true);
    });
  });
});
