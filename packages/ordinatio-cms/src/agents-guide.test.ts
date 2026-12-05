import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as CMS from './index';

const guide = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'AGENTS.md'), 'utf8');

// The guide's example is the first thing a newcomer runs. If it stops working
// the guide is wrong, so it is run here exactly as written.
function exampleCode(): string {
  const section = guide.slice(guide.indexOf('## A working example'));
  const block = /```js\n([\s\S]*?)```/.exec(section);
  if (!block) throw new Error('AGENTS.md has no working example');
  return block[1];
}

describe('AGENTS.md', () => {
  it('has a working example that creates, edits, publishes, previews and renders a page as written', async () => {
    const code = exampleCode().replace(/import \{[\s\S]*?\} from '@ordinatio\/cms';\n/, '');
    const names = ['buildPageData', 'renderPage', 'createCmsApi', 'createFileStorage', 'memoryFileStore', 'describeCms'];
    const run = new (Object.getPrototypeOf(async () => {}).constructor)(...names, `${code}\nreturn { page, data, html, ready: (await describeCms({ storage })).problems };`) as (...args: unknown[]) => Promise<{ page: { id: string; route: string; status: string }; data: { title: string } | null; html: string; ready: string[] }>;

    const result = await run(...names.map(name => (CMS as Record<string, unknown>)[name]));

    expect(result.page.route).toBe('/about');
    expect(result.page.status).toBe('DRAFT');
    expect(result.ready).toEqual([]);
    expect(result.data?.title).toBe('About');
    expect(result.html).toMatch(/<!doctype html>/i);
    expect(result.html).toContain('Hello from About');
  });

  it('names only handlers that exist, in the groups describeCms() reports', async () => {
    const report = await CMS.describeCms();
    const named = [...guide.matchAll(/`cms\.([a-zA-Z]+)\.([a-zA-Z]+)`/g)].map(match => [match[1], match[2]]);

    expect(named.length).toBeGreaterThanOrEqual(9);
    for (const [group, handler] of named) expect(report.api.editing[group], `cms.${group}.${handler}`).toContain(handler);
  });

  it('names only package exports that exist', () => {
    const exported = ['describeCms', 'createCmsApi', 'createCmsPublicApi', 'createFileStorage', 'folderFileStore', 'memoryFileStore', 'createPostgresStorage', 'buildPageData', 'renderPage', 'listSections', 'getSectionFieldSchema'];

    for (const name of exported) {
      expect(guide, name).toContain(name);
      expect(typeof (CMS as Record<string, unknown>)[name], name).toBe('function');
    }
  });
});
