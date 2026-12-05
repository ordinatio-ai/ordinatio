import { describe, expect, it } from 'vitest';
import { summarizeContentHealth } from './health-summary';
import { get, testAccess, testHost, testLogger } from './test-host';
import type { CmsAccess } from './host';

interface Health {
  score: number; published: number; draft: number; stale: number; pending: number; deprecated: number;
  staleDependencies: number; schemaTypes: Array<{ label: string; organizationId: string }>;
}

async function type(access: CmsAccess, organizationId: string, label: string, extra: Record<string, unknown> = {}) {
  return access.storage.cmsSchemaType.create<{ id: string }>({
    data: { slug: `${label}-${organizationId}`.toLowerCase(), label, kind: 'entity', fields: [], isActive: true, organizationId, ...extra },
  });
}

async function artifacts(access: CmsAccess, organizationId: string, statuses: string[]): Promise<string[]> {
  const schemaType = await type(access, organizationId, `Holder ${statuses.join('')}`, { kind: 'content' });
  const ids: string[] = [];
  for (const [index, status] of statuses.entries()) {
    const row = await access.storage.cmsArtifact.create<{ id: string }>({
      data: { schemaTypeId: schemaType.id, contentType: 'ARTICLE', title: `${status} ${index}`, slug: `${organizationId}-${status}-${index}`.toLowerCase(), status, authorId: 'author-1', organizationId },
    });
    ids.push(row.id);
  }
  return ids;
}

const health = async (access: CmsAccess) => (await (await summarizeContentHealth(testHost(access))(get())).json()) as Health;

describe('summarizeContentHealth', () => {
  it('reports a perfect score and zero counts for a site with no content', async () => {
    const response = await summarizeContentHealth(testHost())(get());
    const body = (await response.json()) as Health;

    expect(response.status).toBe(200);
    expect(body).toEqual({ score: 100, published: 0, draft: 0, stale: 0, pending: 0, deprecated: 0, staleDependencies: 0, schemaTypes: [] });
    expect(Object.keys(body)).toEqual(['score', 'published', 'draft', 'stale', 'pending', 'deprecated', 'staleDependencies', 'schemaTypes']);
  });

  it('counts each status separately and scores published against everything not retired', async () => {
    const access = testAccess('site-a');
    await artifacts(access, 'site-a', ['VERIFIED', 'VERIFIED', 'VERIFIED', 'DRAFT', 'STALE', 'STALE', 'PROPOSED', 'DEPRECATED', 'DEPRECATED']);

    const body = await health(access);

    expect(body).toMatchObject({ published: 3, draft: 1, stale: 2, pending: 1, deprecated: 2 });
    expect(body.score).toBe(43);
    expect(body.score).toBe(Math.round((3 / 7) * 100));
  });

  it('scores a site whose only content is retired as healthy, and one with nothing published as zero', async () => {
    const retired = testAccess('site-a');
    await artifacts(retired, 'site-a', ['DEPRECATED']);
    const unpublished = testAccess('site-a');
    await artifacts(unpublished, 'site-a', ['DRAFT', 'PROPOSED']);

    expect((await health(retired)).score).toBe(100);
    expect((await health(unpublished)).score).toBe(0);
    expect((await health(unpublished)).published).toBe(0);
  });

  it('counts out-of-date dependencies through the content that owns them, for this site only', async () => {
    const access = testAccess('site-a');
    const [mine] = await artifacts(access, 'site-a', ['VERIFIED']);
    const [theirs] = await artifacts(access, 'site-b', ['VERIFIED']);
    const dependency = (artifactId: string, targetEntityId: string, isStale: boolean) =>
      ({ artifactId, targetEntityType: 'fabric', targetEntityId, targetFieldKey: 'price', isStale });
    await access.storage.cmsDependency.createMany({
      data: [dependency(mine, 'f-1', true), dependency(mine, 'f-2', true), dependency(mine, 'f-3', false), dependency(theirs, 'f-4', true)],
    });

    const body = await health(access);
    const other = await health({ ...access, organizationId: 'site-b' });

    expect(body.staleDependencies).toBe(2);
    expect(other.staleDependencies).toBe(1);
    expect(body.published).toBe(1);
  });

  it('lists this site\'s active entity types by label, and never another site\'s content or types', async () => {
    const access = testAccess('site-a');
    await type(access, 'site-a', 'Zebra');
    await type(access, 'site-a', 'Apple');
    await type(access, 'site-a', 'Switched off', { isActive: false });
    await type(access, 'site-a', 'Not an entity', { kind: 'content' });
    await type(access, 'site-b', 'Theirs');
    await artifacts(access, 'site-b', ['VERIFIED', 'DRAFT', 'STALE', 'PROPOSED', 'DEPRECATED']);

    const body = await health(access);

    expect(body.schemaTypes.map(schemaType => schemaType.label)).toEqual(['Apple', 'Zebra']);
    expect(body.schemaTypes.every(schemaType => schemaType.organizationId === 'site-a')).toBe(true);
    expect(body).toMatchObject({ score: 100, published: 0, draft: 0, stale: 0, pending: 0, deprecated: 0 });
  });

  it('is switched off with the rest of the CMS, and reports a storage failure under its own code', async () => {
    const off = await summarizeContentHealth(testHost(testAccess(), { isEnabled: feature => feature !== 'CMS_ENABLED' }))(get());
    const log = testLogger();
    const access = testAccess();
    const broken = { ...access, storage: { ...access.storage, cmsArtifact: { ...access.storage.cmsArtifact, count: () => Promise.reject(new Error('disk gone')) } } };
    const failed = await summarizeContentHealth(testHost(broken, { log }))(get('/api/cms/health'));
    const body = (await failed.json()) as { error: string; code: string; ref: string };

    expect(off.status).toBe(503);
    expect(failed.status).toBe(500);
    expect(body).toMatchObject({ error: 'Failed to get health summary', code: 'CMS_253' });
    expect(log.errors).toHaveLength(1);
    expect(log.errors[0].context).toMatchObject({ route: 'GET /api/cms/health', code: 'CMS_253', ref: body.ref, error: 'disk gone' });
  });
});
