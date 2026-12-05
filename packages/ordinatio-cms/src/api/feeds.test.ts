import { describe, expect, it } from 'vitest';
import type { CmsPublicSite } from './public-host';
import { serveFeed } from './feeds';
import { publicHost, publicSite } from './public-test-host';

const get = (site: CmsPublicSite, query = '', extra: Record<string, unknown> = {}) =>
  serveFeed(publicHost(site, { siteUrl: () => 'https://x.example/', ...extra }))(new Request(`https://example.test/api/cms/feeds${query}`));

async function seeded() {
  const site = publicSite({ name: 'Fileside <Studio>' });
  const make = (slug: string, status: string, day: number, organizationId = 'site-a') =>
    site.storage.cmsArtifact.create({ data: { contentType: 'ARTICLE', title: `About ${slug}`, slug, status, tags: ['news'], organizationId, summary: `Summary ${slug}`, publishedAt: new Date(Date.UTC(2026, 0, day)) } });
  await make('one', 'VERIFIED', 1); await make('two', 'VERIFIED', 2); await make('draft', 'DRAFT', 3); await make('theirs', 'VERIFIED', 4, 'site-b');
  return site;
}

describe('serveFeed', () => {
  it('answers RSS by default: the site\'s title, its own feed address, and only its verified content newest first', async () => {
    const response = await get(await seeded());
    const xml = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('application/rss+xml; charset=utf-8');
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600, s-maxage=3600');
    expect(xml).toContain('<title>Fileside &lt;Studio&gt;</title>');
    expect(xml).toContain('<description>News and updates from Fileside &lt;Studio&gt;</description>');
    expect(xml).toContain('href="https://x.example/api/cms/feeds?format=rss"');
    expect(xml.indexOf('about two')).toBe(-1);
    expect(xml.indexOf('About two')).toBeLessThan(xml.indexOf('About one'));
    expect(xml).not.toContain('About draft');
    expect(xml).not.toContain('About theirs');
  });

  it('answers JSON Feed for format=json, with item addresses joined to the site address without a double slash', async () => {
    const response = await get(await seeded(), '?format=json');
    const body = await response.json();

    expect(response.headers.get('Content-Type')).toBe('application/feed+json');
    expect(body).toMatchObject({ title: 'Fileside <Studio>', home_page_url: 'https://x.example', feed_url: 'https://x.example/api/cms/feeds?format=json' });
    expect(body.items.map((entry: { url: string }) => entry.url)).toEqual(['https://x.example/article/two', 'https://x.example/article/one']);
  });

  it('answers 400 for a format or type outside the lists, the format before the limit and the site are touched', async () => {
    const calls: string[] = [];
    const host = { limit: async () => { calls.push('limit'); return null; }, resolveSite: async () => { calls.push('resolve'); return publicSite(); } };

    const badFormat = await get(publicSite(), '?format=atom', host);
    const untouched = [...calls];
    const badType = await get(publicSite(), '?type=POEM');

    expect(badFormat.status).toBe(400);
    expect((await badFormat.json()).code).toBe('INVALID_FORMAT');
    expect(untouched).toEqual([]);
    expect(badType.status).toBe(400);
    expect((await badType.json()).code).toBe('INVALID_TYPE');
  });

  it('is counted in the public feeds bucket', async () => {
    let bucket = '';

    await get(publicSite(), '', { limit: async (_: unknown, name: string) => { bucket = name; return null; } });

    expect(bucket).toBe('cms-public-feeds');
  });

  it('shows an asset from the host\'s address for it', async () => {
    const site = publicSite();
    await site.storage.cmsPublisherPost.upsert({
      where: { organizationId_siteId_route: { organizationId: 'site-a', siteId: 'site-a', route: '/blog/p' } },
      create: { contentItemId: 'p1', organizationId: 'site-a', siteId: 'site-a', destinationId: 'd', route: '/blog/p', status: 'PUBLISHED', title: 'Post', publicationDate: new Date(), publishedAt: new Date(), tags: [], content: [{ type: 'image', assetId: 'asset-9', alt: 'A' }] },
      update: {},
    });

    const byDefault = await (await get(site, '?format=json')).json();
    const byHost = await (await get(site, '?format=json', { assetUrl: (id: string) => `https://cdn.example/${id}` })).json();

    expect(JSON.stringify(byDefault)).toContain('/api/cms/assets/asset-9');
    expect(JSON.stringify(byHost)).toContain('https://cdn.example/asset-9');
  });

  it('answers 500 CMS_248 with a reference when storage fails', async () => {
    const site = publicSite();
    site.storage.cmsArtifact.findMany = async () => { throw new Error('down'); };

    const response = await get(site);

    expect(response.status).toBe(500);
    expect((await response.json()).code).toBe('CMS_248');
  });
});
