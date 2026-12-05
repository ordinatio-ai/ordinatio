import { describe, expect, it, vi } from 'vitest';
import { DEPENDENTS_PAGE_SIZE, getKnowledgeType, updateKnowledgeType } from './knowledge-detail';
import { testAccess, testHost, testLogger } from './test-host';
import type { CmsAccess } from './host';

interface Detail {
  id: string; slug: string; label: string; description: string | null; version: number; fields: unknown; organizationId: string;
  dependents: Array<{ targetEntityId: string; isStale: boolean; artifact: Record<string, unknown> }>;
  dependentsTotal: number; staleDependentsTotal: number; hasMoreDependents: boolean;
}

const url = (slug: string) => `https://example.test/api/cms/knowledge/${slug}`;
const read = (access: CmsAccess, slug: string, extra = {}) => getKnowledgeType(testHost(access, extra))(new Request(url(slug)), { slug });
const patch = (access: CmsAccess, slug: string, body: unknown, extra = {}) =>
  updateKnowledgeType(testHost(access, extra))(
    new Request(url(slug), { method: 'PATCH', body: typeof body === 'string' ? body : JSON.stringify(body) }),
    { slug },
  );
const day = (n: number) => new Date(Date.UTC(2026, 0, n));

function type(access: CmsAccess, organizationId: string, slug: string, extra: Record<string, unknown> = {}) {
  return access.storage.cmsSchemaType.create<{ id: string }>({
    data: { slug, label: 'Fabric', kind: 'entity', fields: [{ key: 'price', label: 'Price', dataType: 'number', required: true }], isActive: true, version: 3, organizationId, ...extra },
  });
}

async function content(access: CmsAccess, organizationId: string, title: string, updatedAt: Date): Promise<string> {
  const holder = await access.storage.cmsSchemaType.create<{ id: string }>({
    data: { slug: `holder-${organizationId}-${title}`.toLowerCase().replace(/\s+/g, '-'), label: 'Article', kind: 'content', fields: [], isActive: true, organizationId },
  });
  const row = await access.storage.cmsArtifact.create<{ id: string }>({
    data: { schemaTypeId: holder.id, contentType: 'ARTICLE', title, slug: `${organizationId}-${title}`.toLowerCase().replace(/\s+/g, '-'), status: 'VERIFIED', authorId: 'author-1', organizationId, updatedAt },
  });
  return row.id;
}

const uses = (artifactId: string, targetEntityType: string, targetEntityId: string, isStale = false) =>
  ({ artifactId, targetEntityType, targetEntityId, targetFieldKey: 'price', isStale });

const storedTypes = (access: CmsAccess) =>
  access.storage.cmsSchemaType.findMany<{ slug: string; label: string; version: number; organizationId: string; fields: unknown }>({ where: { kind: 'entity' }, orderBy: { organizationId: 'asc' } });

describe('getKnowledgeType', () => {
  it('returns the type with its fields and the content that uses it, most recently changed first', async () => {
    const access = testAccess('site-a');
    await type(access, 'site-a', 'fabric');
    const older = await content(access, 'site-a', 'Older article', day(1));
    const newer = await content(access, 'site-a', 'Newer article', day(2));
    await access.storage.cmsDependency.createMany({
      data: [uses(older, 'fabric', 'f-1', true), uses(newer, 'fabric', 'f-2'), uses(newer, 'button', 'b-1', true)],
    });

    const response = await read(access, 'fabric');
    const body = (await response.json()) as Detail;

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ slug: 'fabric', label: 'Fabric', version: 3, dependentsTotal: 2, staleDependentsTotal: 1, hasMoreDependents: false });
    expect(body.fields).toEqual([{ key: 'price', label: 'Price', dataType: 'number', required: true }]);
    expect(body.dependents.map(dependent => dependent.artifact.title)).toEqual(['Newer article', 'Older article']);
    expect(Object.keys(body.dependents[0].artifact).sort()).toEqual(['contentType', 'id', 'slug', 'status', 'title', 'updatedAt']);
  });

  it('reads a field list that was stored as text', async () => {
    const access = testAccess('site-a');
    await type(access, 'site-a', 'fabric', { fields: JSON.stringify([{ key: 'weight' }]) });

    const body = (await (await read(access, 'fabric')).json()) as Detail;

    expect(body.fields).toEqual([{ key: 'weight' }]);
    expect(body.dependents).toEqual([]);
    expect(body.dependentsTotal).toBe(0);
  });

  it('answers 404 for an unknown slug, another site\'s type, or no slug, and never counts another site\'s content', async () => {
    const access = testAccess('site-a');
    await type(access, 'site-b', 'theirs');
    await type(access, 'site-a', 'fabric');
    await type(access, 'site-b', 'fabric-b', { label: 'Their fabric' });
    const theirArticle = await content(access, 'site-b', 'Their article', day(1));
    await access.storage.cmsDependency.createMany({ data: [uses(theirArticle, 'fabric', 'f-9', true)] });

    const unknown = await read(access, 'nothing');
    const foreign = await read(access, 'theirs');
    const noSlug = await getKnowledgeType(testHost(access))(new Request(url('x')));
    const mine = (await (await read(access, 'fabric')).json()) as Detail;

    expect([unknown.status, foreign.status, noSlug.status]).toEqual([404, 404, 404]);
    expect(await foreign.json()).toEqual({ error: 'Knowledge type not found' });
    expect(mine).toMatchObject({ dependents: [], dependentsTotal: 0, staleDependentsTotal: 0 });
  });

  it('caps the list at the page size while both totals keep counting, including out-of-date rows past the cap', async () => {
    const access = testAccess('site-a');
    await type(access, 'site-a', 'fabric');
    const rows = [];
    for (let index = 0; index <= DEPENDENTS_PAGE_SIZE; index++) {
      // The oldest article is the out-of-date one, so it falls past the cap.
      rows.push(uses(await content(access, 'site-a', `Article ${index}`, day(index + 1)), 'fabric', `f-${index}`, index === 0));
    }
    await access.storage.cmsDependency.createMany({ data: rows });

    const body = (await (await read(access, 'fabric')).json()) as Detail;

    expect(body.dependents).toHaveLength(DEPENDENTS_PAGE_SIZE);
    expect(body).toMatchObject({ dependentsTotal: 51, staleDependentsTotal: 1, hasMoreDependents: true });
    expect(body.dependents.some(dependent => dependent.isStale)).toBe(false);
    expect(body.dependents[0].artifact.title).toBe('Article 50');
  });

  it('is switched off with the CMS, and reports a storage failure under CMS_251', async () => {
    const access = testAccess('site-a');
    await type(access, 'site-a', 'fabric');
    const log = testLogger();
    const broken = { ...access, storage: { ...access.storage, cmsDependency: { ...access.storage.cmsDependency, count: () => Promise.reject(new Error('disk gone')) } } };

    const off = await read(access, 'fabric', { isEnabled: () => false });
    const failed = await read(broken, 'fabric', { log });
    const body = (await failed.json()) as { error: string; code: string; ref: string };

    expect(off.status).toBe(503);
    expect(failed.status).toBe(500);
    expect(body).toMatchObject({ error: 'Failed to get knowledge type', code: 'CMS_251' });
    expect(log.errors[0].context).toMatchObject({ route: 'GET /api/cms/knowledge/fabric', code: 'CMS_251', ref: body.ref, error: 'disk gone' });
  });
});

describe('updateKnowledgeType', () => {
  it('changes only what was sent and moves the version on by one', async () => {
    const access = testAccess('site-a');
    await type(access, 'site-a', 'fabric', { description: 'Cloth' });

    const response = await patch(access, 'fabric', { label: 'Cloth type' });
    const body = (await response.json()) as Detail;
    const again = (await (await patch(access, 'fabric', { description: 'All cloth', fields: [{ key: 'mill', label: 'Mill', dataType: 'text', required: false }] })).json()) as Detail;

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ slug: 'fabric', label: 'Cloth type', description: 'Cloth', version: 4 });
    expect(body.fields).toEqual([{ key: 'price', label: 'Price', dataType: 'number', required: true }]);
    expect(again).toMatchObject({ label: 'Cloth type', description: 'All cloth', version: 5 });
    expect(again.fields).toEqual([{ key: 'mill', label: 'Mill', dataType: 'text', required: false }]);
  });

  it('writes to the row it confirmed as this site\'s, by id', async () => {
    const access = testAccess('site-a');
    const mine = await type(access, 'site-a', 'fabric');
    const writes: unknown[] = [];
    const recording = {
      ...access,
      storage: {
        ...access.storage,
        cmsSchemaType: {
          ...access.storage.cmsSchemaType,
          update: (args: { where: unknown }) => {
            writes.push(args.where);
            return access.storage.cmsSchemaType.update(args);
          },
        },
      },
    };

    const response = await patch(recording as CmsAccess, 'fabric', { label: 'Cloth' });

    expect(response.status).toBe(200);
    expect(writes).toEqual([{ id: mine.id }]);
    expect((await storedTypes(access))[0].label).toBe('Cloth');
  });

  it('moves the version on even when nothing else was sent', async () => {
    const access = testAccess('site-a');
    await type(access, 'site-a', 'fabric');

    const body = (await (await patch(access, 'fabric', {})).json()) as Detail;

    expect(body.version).toBe(4);
    expect(body.label).toBe('Fabric');
    expect((await storedTypes(access))[0].version).toBe(4);
  });

  it('answers 404 and writes nothing for another site\'s type, an unknown slug, or no slug', async () => {
    const access = testAccess('site-a');
    await type(access, 'site-a', 'mine');
    await type(access, 'site-b', 'theirs');
    const before = await storedTypes(access);

    const foreign = await patch(access, 'theirs', { label: 'Taken over' });
    const unknown = await patch(access, 'nothing', { label: 'New' });
    const noSlug = await updateKnowledgeType(testHost(access))(new Request(url('x'), { method: 'PATCH', body: JSON.stringify({ label: 'Any' }) }));

    expect([foreign.status, unknown.status, noSlug.status]).toEqual([404, 404, 404]);
    expect(await foreign.json()).toEqual({ error: 'Knowledge type not found' });
    expect(await storedTypes(access)).toEqual(before);
  });

  it.each([
    ['an empty label', { label: '' }, 'label'],
    ['a label over 200 characters', { label: 'l'.repeat(201) }, 'label'],
    ['a description over 2000 characters', { description: 'd'.repeat(2001) }, 'description'],
    ['fields that are not a list', { fields: 'price' }, 'fields'],
    ['a field with no key', { fields: [{ label: 'Price', dataType: 'number', required: true }] }, 'fields'],
  ])('refuses %s before looking the type up, and writes nothing', async (_label, body, field) => {
    const access = testAccess('site-a');
    await type(access, 'site-a', 'fabric');

    const known = await patch(access, 'fabric', body);
    const unknown = await patch(access, 'nothing', body);
    const answer = (await known.json()) as { error: string; details: Array<{ path: Array<string | number> }> };

    expect([known.status, unknown.status]).toEqual([400, 400]);
    expect(answer.error).toBe('Validation failed');
    expect(answer.details[0].path[0]).toBe(field);
    expect((await storedTypes(access))[0]).toMatchObject({ label: 'Fabric', version: 3 });
  });

  it('asks the host\'s limit before reading the request, under the update bucket', async () => {
    const access = testAccess('site-a');
    await type(access, 'site-a', 'fabric');
    const limit = vi.fn(async () => new Response(null, { status: 429 }));
    const request = new Request(url('fabric'), { method: 'PATCH', body: JSON.stringify({ label: 'Changed' }) });

    const response = await updateKnowledgeType(testHost(access, { limit }))(request, { slug: 'fabric' });

    expect(response.status).toBe(429);
    expect(limit).toHaveBeenCalledWith(access, 'cms-knowledge-update', 'update');
    expect(request.bodyUsed).toBe(false);
    expect((await storedTypes(access))[0]).toMatchObject({ label: 'Fabric', version: 3 });
  });

  it('is switched off with the CMS, and reports an unreadable body or a failed write under CMS_251', async () => {
    const access = testAccess('site-a');
    await type(access, 'site-a', 'fabric');
    const log = testLogger();
    const broken = { ...access, storage: { ...access.storage, cmsSchemaType: { ...access.storage.cmsSchemaType, update: () => Promise.reject(new Error('disk gone')) } } };

    const off = await patch(access, 'fabric', { label: 'Changed' }, { isEnabled: () => false });
    const unreadable = await patch(access, 'fabric', 'this is not json', { log });
    const failed = await patch(broken, 'fabric', { label: 'Changed' }, { log });
    const body = (await failed.json()) as { error: string; code: string; ref: string };

    expect(off.status).toBe(503);
    expect([unreadable.status, failed.status]).toEqual([400, 500]);
    expect(await unreadable.json()).toMatchObject({ code: 'INVALID_JSON' });
    expect(body).toMatchObject({ error: 'Failed to update knowledge type', code: 'CMS_251' });
    expect(log.errors.map(entry => entry.context?.code)).toEqual(['CMS_251']);
    expect(log.errors[0].context).toMatchObject({ route: 'PATCH /api/cms/knowledge/fabric', ref: body.ref, error: 'disk gone' });
  });
});
