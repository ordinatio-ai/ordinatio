import { describe, expect, it } from 'vitest';
import { listKnowledgeTypes } from './knowledge-list';
import { get, testAccess, testHost, testLogger } from './test-host';
import type { CmsAccess } from './host';

interface Listing { items: Array<{ label: string; kind: string; organizationId: string; fields: unknown[] }>; total: number }

function type(access: CmsAccess, organizationId: string, label: string, extra: Record<string, unknown> = {}) {
  return access.storage.cmsSchemaType.create({
    data: { slug: `${label}-${organizationId}`.toLowerCase(), label, kind: 'entity', fields: [{ key: 'name', type: 'text' }], isActive: true, organizationId, ...extra },
  });
}

const listing = async (access: CmsAccess, path = '/api/cms/knowledge') =>
  (await (await listKnowledgeTypes(testHost(access))(get(path))).json()) as Listing;

describe('listKnowledgeTypes', () => {
  it('answers an empty list with a zero total for a site with no types', async () => {
    const response = await listKnowledgeTypes(testHost())(get());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ items: [], total: 0 });
    expect(response.headers.get('content-type')).toContain('application/json');
  });

  it('lists this site\'s active entity types by label with their fields, and never another site\'s', async () => {
    const access = testAccess('site-a');
    await type(access, 'site-a', 'Zebra');
    await type(access, 'site-a', 'Apple');
    await type(access, 'site-a', 'Switched off', { isActive: false });
    await type(access, 'site-b', 'Theirs');

    const body = await listing(access);

    expect(body.items.map(item => item.label)).toEqual(['Apple', 'Zebra']);
    expect(body.total).toBe(2);
    expect(body.items.every(item => item.organizationId === 'site-a')).toBe(true);
    expect(body.items[0].fields).toEqual([{ key: 'name', type: 'text' }]);
  });

  it('lists entities unless ?kind= asks for another family, still within this site', async () => {
    const access = testAccess('site-a');
    await type(access, 'site-a', 'Fabric');
    await type(access, 'site-a', 'Article', { kind: 'content' });
    await type(access, 'site-b', 'Their article', { kind: 'content' });

    const byDefault = await listing(access);
    const emptyKind = await listing(access, '/api/cms/knowledge?kind=');
    const content = await listing(access, '/api/cms/knowledge?kind=content');
    const unknown = await listing(access, '/api/cms/knowledge?kind=nothing');

    expect(byDefault.items.map(item => item.label)).toEqual(['Fabric']);
    expect(emptyKind.items.map(item => item.label)).toEqual(['Fabric']);
    expect(content.items.map(item => item.label)).toEqual(['Article']);
    expect(unknown).toEqual({ items: [], total: 0 });
  });

  it('is switched off with the rest of the CMS, and reports a storage failure under its own code', async () => {
    const off = await listKnowledgeTypes(testHost(testAccess(), { isEnabled: feature => feature !== 'CMS_ENABLED' }))(get());
    const log = testLogger();
    const access = testAccess();
    const broken = { ...access, storage: { ...access.storage, cmsSchemaType: { ...access.storage.cmsSchemaType, findMany: () => Promise.reject(new Error('disk gone')) } } };
    const failed = await listKnowledgeTypes(testHost(broken, { log }))(get('/api/cms/knowledge'));
    const body = (await failed.json()) as { error: string; code: string; ref: string };

    expect(off.status).toBe(503);
    expect(failed.status).toBe(500);
    expect(body).toMatchObject({ error: 'Failed to list knowledge types', code: 'CMS_251' });
    expect(log.errors).toHaveLength(1);
    expect(log.errors[0].context).toMatchObject({ route: 'GET /api/cms/knowledge', code: 'CMS_251', ref: body.ref, error: 'disk gone' });
  });
});
