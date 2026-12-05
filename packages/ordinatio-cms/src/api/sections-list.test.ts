import { describe, expect, it } from 'vitest';
import '../index';
import { listSections } from '../templates/sections/types';
import { listSectionCatalog } from './sections-list';
import { get, testAccess, testHost, testLogger } from './test-host';

interface CatalogEntry { id: string; name: string; category: string; description: string | null; variationCount: number }

async function catalog(response: Response): Promise<CatalogEntry[]> {
  return ((await response.json()) as { sections: CatalogEntry[] }).sections;
}

describe('listSectionCatalog', () => {
  it('lists every registered section, with zero saved looks on a new site', async () => {
    const response = await listSectionCatalog(testHost())(get());
    const sections = await catalog(response);

    expect(response.status).toBe(200);
    expect(sections.map(section => section.id)).toEqual(listSections().map(meta => meta.id));
    expect(sections.length).toBeGreaterThan(10);
    expect(sections.every(section => section.variationCount === 0)).toBe(true);
    expect(Object.keys(sections[0])).toEqual(['id', 'name', 'category', 'description', 'variationCount']);
  });

  it('counts this site\'s saved looks per section and never another site\'s', async () => {
    const access = testAccess('site-a');
    const [first, second] = listSections();
    const save = (sectionType: string, name: string, organizationId: string) =>
      access.storage.cmsSectionPreset.create({ data: { sectionType, name, props: {}, organizationId } });
    await save(first.id, 'One', 'site-a');
    await save(first.id, 'Two', 'site-a');
    await save(second.id, 'Theirs', 'site-b');

    const sections = await catalog(await listSectionCatalog(testHost(access))(get()));
    const count = (id: string) => sections.find(section => section.id === id)?.variationCount;

    expect(count(first.id)).toBe(2);
    expect(count(second.id)).toBe(0);
    expect(sections.reduce((sum, section) => sum + section.variationCount, 0)).toBe(2);
  });

  it('reads storage exactly once, however many section kinds exist', async () => {
    const access = testAccess();
    const calls: string[] = [];
    const counting = new Proxy(access.storage, {
      get: (tables, table: string) =>
        new Proxy(Reflect.get(tables, table) as object, {
          get: (operations, operation: string) => (...args: unknown[]) => {
            calls.push(`${table}.${operation}`);
            return (Reflect.get(operations, operation) as (...a: unknown[]) => unknown)(...args);
          },
        }),
    });

    const response = await listSectionCatalog(testHost({ ...access, storage: counting }))(get());

    expect(response.status).toBe(200);
    expect(listSections().length).toBeGreaterThan(1);
    expect(calls).toEqual(['cmsSectionPreset.groupBy']);
  });

  it('is switched off by the section-presets feature', async () => {
    const asked: string[] = [];
    const host = testHost(testAccess(), {
      isEnabled: feature => {
        asked.push(feature);
        return false;
      },
    });

    const response = await listSectionCatalog(host)(get());

    expect(response.status).toBe(503);
    expect(asked).toEqual(['CMS_SECTION_PRESETS']);
    expect((await response.json()).code).toBe('FEATURE_DISABLED');
  });

  it('answers CMS_254 when storage fails', async () => {
    const log = testLogger();
    const access = testAccess();
    const broken = { ...access, storage: { ...access.storage, cmsSectionPreset: { ...access.storage.cmsSectionPreset, groupBy: async () => Promise.reject(new Error('unreachable')) } } };

    const response = await listSectionCatalog(testHost(broken, { log }))(get());
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({ error: 'Failed to list sections', code: 'CMS_254', ref: expect.stringMatching(/^CMS_254-/) });
    expect(log.errors[0].error?.message).toBe('unreachable');
  });
});
