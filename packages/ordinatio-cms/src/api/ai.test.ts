import { describe, expect, it } from 'vitest';
import type { CmsPublicSite } from './public-host';
import { serveAiEndpoint } from './ai';
import { publicHost, publicSite } from './public-test-host';

const get = (site: CmsPublicSite, query = '', extra = {}) =>
  serveAiEndpoint(publicHost(site, extra))(new Request(`https://example.test/api/cms/ai${query}`));
const answer = async (response: Response) => (await response.json()) as Record<string, any>;

async function seeded() {
  const site = publicSite();
  const s = site.storage;
  const view = (route: string, status: string, organizationId = 'site-a') =>
    s.cmsView.create({ data: { route, title: route, template: 'default', status, organizationId, publishedAt: new Date(Date.UTC(2026, 0, 1)) } });
  await view('/b', 'VERIFIED'); await view('/a', 'VERIFIED'); await view('/draft', 'DRAFT'); await view('/theirs', 'VERIFIED', 'site-b');
  const artifact = (slug: string, status: string, day: number, organizationId = 'site-a') =>
    s.cmsArtifact.create({ data: { contentType: 'ARTICLE', title: slug, slug, status, tags: [], organizationId, publishedAt: new Date(Date.UTC(2026, 0, day)) } });
  await artifact('old', 'VERIFIED', 1); await artifact('new', 'VERIFIED', 2); await artifact('draft', 'DRAFT', 3); await artifact('theirs', 'VERIFIED', 4, 'site-b');
  return site;
}

describe('identity', () => {
  it('answers the site\'s name, address and capabilities, cached for an hour', async () => {
    const site = publicSite({ settings: { publicDescription: 'Custom studio', industry: 'fashion' } });

    const response = await get(site, '', { siteUrl: () => ' https://fileside.example ' });
    const body = await answer(response);

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600, s-maxage=3600');
    expect(body).toMatchObject({ name: 'Fileside Studio', description: 'Custom studio', url: 'https://fileside.example', type: 'business', industry: 'fashion' });
    expect(body.capabilities).toContain('knowledge-pack');
  });

  it('falls back to a plain description, and leaves industry out, when the site has set neither', async () => {
    const body = await answer(await get(publicSite()));

    expect(body.description).toBe('Published content and structured knowledge from Fileside Studio');
    expect('industry' in body).toBe(false);
  });

  it('ignores settings that are not text', async () => {
    const body = await answer(await get(publicSite({ settings: { publicDescription: 5, industry: { x: 1 } } })));

    expect(body.description).toContain('Published content');
    expect('industry' in body).toBe(false);
  });
});

describe('index', () => {
  it('lists this site\'s verified pages by address and its verified content newest first, with totals', async () => {
    const body = await answer(await get(await seeded(), '?endpoint=index'));

    expect(body.pages.map((page: { route: string }) => page.route)).toEqual(['/a', '/b']);
    expect(body.content.map((item: { slug: string }) => item.slug)).toEqual(['new', 'old']);
    expect(body).toMatchObject({ offset: 0, pagesTotal: 2, contentTotal: 2, hasMorePages: false, hasMoreContent: false, version: '1.0' });
    expect(Object.keys(body.pages[0]).sort()).toEqual(['publishedAt', 'route', 'template', 'title']);
  });

  it('walks pages of the list with a validated offset, and answers 400 for one that is not a whole number', async () => {
    const site = await seeded();

    const second = await answer(await get(site, '?endpoint=index&offset=1'));
    const bad = await Promise.all(['-1', '1.5', 'abc'].map(offset => get(site, `?endpoint=index&offset=${offset}`)));

    expect(second.pages.map((page: { route: string }) => page.route)).toEqual(['/b']);
    expect(second.hasMorePages).toBe(false);
    expect(bad.map(response => response.status)).toEqual([400, 400, 400]);
    expect((await answer(bad[0])).code).toBe('INVALID_OFFSET');
  });
});

describe('index bounds', () => {
  it('returns at most 500 of each list, with the real totals and "has more" true, so the list can be walked to its end', async () => {
    const site = publicSite();
    for (let index = 0; index < 501; index++) {
      await site.storage.cmsView.create({ data: { route: `/p${String(index).padStart(3, '0')}`, title: 'P', template: 'default', status: 'VERIFIED', organizationId: 'site-a' } });
      await site.storage.cmsArtifact.create({ data: { contentType: 'ARTICLE', title: 'A', slug: `a${index}`, status: 'VERIFIED', tags: [], organizationId: 'site-a', publishedAt: new Date(Date.UTC(2026, 0, 1) + index) } });
    }

    const first = await answer(await get(site, '?endpoint=index'));
    const last = await answer(await get(site, '?endpoint=index&offset=500'));

    expect(first.pages).toHaveLength(500);
    expect(first.content).toHaveLength(500);
    expect(first).toMatchObject({ pagesTotal: 501, contentTotal: 501, hasMorePages: true, hasMoreContent: true });
    expect(last.pages).toHaveLength(1);
    expect(last).toMatchObject({ hasMorePages: false, hasMoreContent: false });
    // A thousand rows are written first, which can pass the default five seconds on a busy machine.
  }, 30_000);
});

describe('knowledge-pack', () => {
  it('lists this site\'s active entity types by label, with the fields as data, and how many items are published', async () => {
    const site = await seeded();
    const type = (slug: string, label: string, isActive: boolean, organizationId: string, fields: unknown) =>
      site.storage.cmsSchemaType.create({ data: { slug, label, kind: 'entity', isActive, organizationId, fields, description: null } });
    await type('b-type', 'Beta', true, 'site-a', '[{"name":"x"}]'); await type('a-type', 'Alpha', true, 'site-a', [{ name: 'y' }]);
    await type('off', 'Off', false, 'site-a', []); await type('theirs', 'Theirs', true, 'site-b', []);

    const body = await answer(await get(site, '?endpoint=knowledge-pack'));

    expect(body.entityTypes.map((entry: { label: string }) => entry.label)).toEqual(['Alpha', 'Beta']);
    expect(body.entityTypes[1].fields).toEqual([{ name: 'x' }]);
    expect(body.entityTypes[0].fields).toEqual([{ name: 'y' }]);
    expect(body.contentSummary).toEqual({ totalPublished: 2 });
  });
});

describe('updates', () => {
  async function withEvents(count: number, sameInstant = false) {
    const site = publicSite();
    const tied = Date.now();
    for (let index = 0; index < count; index++) {
      await site.storage.cmsVerificationEvent.create({
        data: { id: `e${String(index).padStart(4, '0')}`, entityType: 'artifact', entityId: `a${index}`, fromStatus: 'DRAFT', toStatus: index % 4 === 0 ? 'VERIFIED' : index % 4 === 1 ? 'STALE' : index % 4 === 2 ? 'DEPRECATED' : 'PROPOSED', reason: null, verifiedBy: 'u', organizationId: 'site-a', createdAt: new Date(sameInstant ? tied : Date.now() - 1000 * (count - index)) },
      });
    }
    await site.storage.cmsVerificationEvent.create({ data: { id: 'theirs', entityType: 'artifact', entityId: 'x', fromStatus: 'DRAFT', toStatus: 'VERIFIED', verifiedBy: 'u', organizationId: 'site-b', createdAt: new Date() } });
    return site;
  }

  it('answers this site\'s public updates oldest first, naming what each one was, leaving out proposals and review notes', async () => {
    const body = await answer(await get(await withEvents(4), '?endpoint=updates'));

    expect(body.updates.map((update: { type: string }) => update.type)).toEqual(['published', 'stale', 'archived']);
    expect(body.updates.every((update: Record<string, unknown>) => !('reason' in update))).toBe(true);
    expect(body.updates.map((update: { id: string }) => update.id)).not.toContain('theirs');
    expect(body).toMatchObject({ hasMore: false, nextSince: null, nextSinceId: null });
  });

  it('walks forward through more than a page without skipping or repeating, even when events share one instant', async () => {
    const site = await withEvents(150, true);
    const seen: string[] = [];
    let query = '?endpoint=updates&since=2020-01-01T00:00:00Z';

    for (let guard = 0; guard < 5; guard++) {
      const body = await answer(await get(site, query));
      seen.push(...body.updates.map((update: { id: string }) => update.id));
      if (!body.hasMore) break;
      query = `?endpoint=updates&since=${encodeURIComponent(body.nextSince)}&sinceId=${body.nextSinceId}`;
    }

    // Every fourth event is a proposal, which is not served.
    expect(seen).toHaveLength(113);
    expect(new Set(seen).size).toBe(113);
  });

  it('defaults to the last seven days, and answers 400 for a date that does not parse', async () => {
    const site = publicSite();
    await site.storage.cmsVerificationEvent.create({ data: { id: 'old', entityType: 'artifact', entityId: 'a', fromStatus: 'DRAFT', toStatus: 'VERIFIED', verifiedBy: 'u', organizationId: 'site-a', createdAt: new Date(Date.now() - 8 * 24 * 3600 * 1000) } });
    await site.storage.cmsVerificationEvent.create({ data: { id: 'recent', entityType: 'artifact', entityId: 'b', fromStatus: 'DRAFT', toStatus: 'VERIFIED', verifiedBy: 'u', organizationId: 'site-a', createdAt: new Date(Date.now() - 24 * 3600 * 1000) } });

    const body = await answer(await get(site, '?endpoint=updates'));
    const bad = await get(site, '?endpoint=updates&since=garbage');

    expect(body.updates.map((update: { id: string }) => update.id)).toEqual(['recent']);
    expect(bad.status).toBe(400);
    expect((await answer(bad)).code).toBe('INVALID_SINCE');
  });
});

describe('the endpoint itself', () => {
  it('answers 400 for an unknown endpoint, before the limit and the site are touched', async () => {
    const calls: string[] = [];

    const response = await get(publicSite(), '?endpoint=secrets', { limit: async () => { calls.push('limit'); return null; }, resolveSite: async () => { calls.push('resolve'); return publicSite(); } });

    expect(response.status).toBe(400);
    expect(calls).toEqual([]);
  });

  it('is counted in the public AI bucket', async () => {
    let bucket = '';

    await get(publicSite(), '', { limit: async (_: unknown, name: string) => { bucket = name; return null; } });

    expect(bucket).toBe('cms-public-ai');
  });

  it('answers 500 CMS_249 with a reference when storage fails', async () => {
    const site = publicSite();
    site.storage.cmsView.findMany = async () => { throw new Error('down'); };

    const response = await get(site, '?endpoint=index');

    expect(response.status).toBe(500);
    expect((await answer(response)).code).toBe('CMS_249');
  });
});
