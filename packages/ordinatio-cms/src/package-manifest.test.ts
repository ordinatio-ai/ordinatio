import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import tsupConfig from '../tsup.config';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  exports: Record<string, unknown>;
  files: string[];
  bin: Record<string, string>;
  publishConfig: { main: string; types: string; exports: Record<string, { import: string; types: string }> };
};

// What `pnpm build` writes, by entry name, from the build's own config.
const configs = (Array.isArray(tsupConfig) ? tsupConfig : [tsupConfig]) as Array<{ entry?: unknown; dts?: unknown }>;
const entries = configs.flatMap(config => (config.entry && typeof config.entry === 'object' ? Object.keys(config.entry as object) : []));
const entryNameOf = (target: string): string => target.replace(/^\.\/dist\//, '').replace(/\.(d\.mts|mjs)$/, '');

describe('package manifest', () => {
  it('lets a published install import everything a source install can, and nothing else', () => {
    expect(Object.keys(manifest.publishConfig.exports).sort()).toEqual(Object.keys(manifest.exports).sort());
  });

  it('points every published entry at a built .mjs and its .d.mts under dist', () => {
    for (const [key, entry] of Object.entries(manifest.publishConfig.exports)) {
      expect(entry.import, key).toMatch(/^\.\/dist\/.+\.mjs$/);
      expect(entry.types, key).toMatch(/^\.\/dist\/.+\.d\.mts$/);
      expect(entryNameOf(entry.types), key).toBe(entryNameOf(entry.import));
    }
    expect(manifest.publishConfig.main).toBe(manifest.publishConfig.exports['.'].import);
    expect(manifest.publishConfig.types).toBe(manifest.publishConfig.exports['.'].types);
  });

  it('is built from exactly the entries the published exports name, each with type declarations', () => {
    const named = Object.values(manifest.publishConfig.exports).map(entry => entryNameOf(entry.import)).sort();

    expect([...entries].sort()).toEqual(named);
    expect(configs.filter(config => config.entry && config.dts !== true)).toEqual([]);
  });

  it('lists only files that exist, and ships the licence, the guide and the changelog', () => {
    for (const file of manifest.files.filter(name => name !== 'dist')) expect(existsSync(join(root, file)), file).toBe(true);
    expect(manifest.files).toEqual(expect.arrayContaining(['LICENSE', 'AGENTS.md', 'CHANGELOG.md', 'README.md']));
  });

  it('has a command-line tool that loads the built package', () => {
    const [target] = Object.values(manifest.bin);

    expect(readFileSync(join(root, target), 'utf8')).toContain("'../dist/index.mjs'");
  });
});
