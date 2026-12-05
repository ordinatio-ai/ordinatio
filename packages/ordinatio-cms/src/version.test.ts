import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CMS_PACKAGE_NAME, CMS_VERSION } from './version';

describe('version constants', () => {
  it('match package.json, so a version bump cannot leave describeCms() reporting the old one', () => {
    const manifest = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json'), 'utf8')) as { name: string; version: string };

    expect(CMS_PACKAGE_NAME).toBe(manifest.name);
    expect(CMS_VERSION).toBe(manifest.version);
    expect(CMS_VERSION).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/);
  });
});
