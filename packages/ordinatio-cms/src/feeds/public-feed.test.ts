import { describe, expect, it } from 'vitest';
import { createFileStorage } from '../storage/file/storage';
import { memoryFileStore } from '../storage/file/store';
import type { CmsStorage } from '../storage/types';
import {
  buildArtifactFeedUrl, buildJsonFeedBody, buildPublisherFeedUrl, buildRssFeedXml, fetchMergedFeedItems, mergeFeedItems, type FeedItemWithUrl,
} from './public-feed';

const item = (id: string, publishedAt: string, extra: Partial<FeedItemWithUrl> = {}): FeedItemWithUrl => ({
  id, title: `Title ${id}`, slug: id, contentType: 'ARTICLE', summary: null, bodyHtml: null, authorName: null,
  publishedAt, updatedAt: publishedAt, tags: [], url: `https://x.example/${id}`, ...extra,
});
const config = { title: 'Site', description: 'About', siteUrl: 'https://x.example', feedUrl: 'https://x.example/feed', language: 'en-us' };

describe('addresses', () => {
  it('builds a content address from the type in lower case and the slug, and a post address with exactly one slash', () => {
    expect(buildArtifactFeedUrl('RELEASE_NOTE', 'v2', 'https://x.example')).toBe('https://x.example/release_note/v2');
    expect(buildPublisherFeedUrl('/blog/post', 'https://x.example')).toBe('https://x.example/blog/post');
    expect(buildPublisherFeedUrl('blog/post', 'https://x.example')).toBe('https://x.example/blog/post');
  });
});

describe('mergeFeedItems', () => {
  it('puts the newest first across both lists and keeps only as many as asked', () => {
    const merged = mergeFeedItems([item('a', '2026-01-01T00:00:00Z'), item('c', '2026-03-01T00:00:00Z')], [item('b', '2026-02-01T00:00:00Z'), item('d', '2026-04-01T00:00:00Z')], 3);

    expect(merged.map(entry => entry.id)).toEqual(['d', 'c', 'b']);
  });

  it('keeps the order it was given for items published at the same instant', () => {
    const merged = mergeFeedItems([item('a', '2026-01-01T00:00:00Z'), item('b', '2026-01-01T00:00:00Z')], [item('c', '2026-01-01T00:00:00Z')], 10);

    expect(merged.map(entry => entry.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('buildJsonFeedBody', () => {
  it('writes the JSON Feed fields, leaving tags out when there are none', () => {
    const body = buildJsonFeedBody(config, [item('a', '2026-01-01T00:00:00Z', { summary: 'S', bodyHtml: '<p>B</p>', tags: ['t'] }), item('b', '2026-01-02T00:00:00Z')]);

    expect(body).toMatchObject({ version: 'https://jsonfeed.org/version/1.1', title: 'Site', home_page_url: 'https://x.example', feed_url: 'https://x.example/feed', language: 'en-us' });
    expect(body.items[0]).toEqual({ id: 'a', title: 'Title a', url: 'https://x.example/a', summary: 'S', content_html: '<p>B</p>', date_published: '2026-01-01T00:00:00Z', date_modified: '2026-01-01T00:00:00Z', tags: ['t'] });
    expect(body.items[1].tags).toBeUndefined();
  });
});

describe('buildRssFeedXml', () => {
  it('writes an RSS 2.0 channel with the feed\'s own address and one item each, escaping every text', () => {
    const xml = buildRssFeedXml({ ...config, title: 'A & B <site>' }, [item('a', '2026-01-01T00:00:00Z', { title: 'Tom & "Jerry" <b>', summary: "It's", tags: ['x&y'] })]);

    expect(xml).toContain('<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">');
    expect(xml).toContain('<title>A &amp; B &lt;site&gt;</title>');
    expect(xml).toContain('<atom:link href="https://x.example/feed" rel="self" type="application/rss+xml" />');
    expect(xml).toContain('<title>Tom &amp; &quot;Jerry&quot; &lt;b&gt;</title>');
    expect(xml).toContain('<description>It&apos;s</description>');
    expect(xml).toContain('<category>x&amp;y</category>');
    expect(xml).toContain('<guid isPermaLink="true">https://x.example/a</guid>');
    expect(xml).toContain(`<pubDate>${new Date('2026-01-01T00:00:00Z').toUTCString()}</pubDate>`);
    expect(xml).not.toMatch(/<b>|<site>/);
  });

  it('leaves the description out of an item with no summary', () => {
    const xml = buildRssFeedXml(config, [item('a', '2026-01-01T00:00:00Z')]);

    expect(xml.split('\n').filter(line => line.startsWith('    <description>'))).toEqual([]);
  });
});

describe('fetchMergedFeedItems', () => {
  const noWarn = () => {};
  const assetUrl = (id: string) => `/a/${id}`;
  async function seeded() {
    const storage: CmsStorage = createFileStorage(memoryFileStore());
    const artifact = async (slug: string, status: string, day: number, organizationId = 'site-a', extra: Record<string, unknown> = {}) => {
      const row = await storage.cmsArtifact.create<{ id: string }>({ data: { contentType: 'ARTICLE', title: slug, slug, status, tags: ['t'], organizationId, authorId: 'author-1', publishedAt: new Date(Date.UTC(2026, 0, day)), ...extra } });
      await storage.cmsArtifactVersion.create({ data: { artifactId: row.id, version: 1, bodyHtml: `<p>${slug} v1</p>` } });
      await storage.cmsArtifactVersion.create({ data: { artifactId: row.id, version: 2, bodyHtml: `<p>${slug} v2</p>` } });
      return row;
    };
    await artifact('old', 'VERIFIED', 1); await artifact('new', 'VERIFIED', 3); await artifact('draft', 'DRAFT', 5);
    await artifact('theirs', 'VERIFIED', 6, 'site-b'); await artifact('faq', 'VERIFIED', 2, 'site-a', { contentType: 'FAQ' });
    return storage;
  }

  it('lists only this site\'s verified content, newest first, each with its newest version\'s body, its author and its address', async () => {
    const storage = await seeded();

    const items = await fetchMergedFeedItems(storage, 'site-a', undefined, 'https://x.example', assetUrl, noWarn);

    expect(items.map(entry => entry.slug)).toEqual(['new', 'faq', 'old']);
    expect(items[0]).toMatchObject({ bodyHtml: '<p>new v2</p>', authorName: 'author-1', url: 'https://x.example/article/new', tags: ['t'] });
    expect(items[1].url).toBe('https://x.example/faq/faq');
  });

  it('narrows to one type, and gives posts only to articles', async () => {
    const storage = await seeded();
    await storage.cmsPublisherPost.upsert({
      where: { organizationId_siteId_route: { organizationId: 'site-a', siteId: 'site-a', route: '/blog/hello' } },
      create: { contentItemId: 'p1', organizationId: 'site-a', siteId: 'site-a', destinationId: 'd', route: '/blog/hello', status: 'PUBLISHED', title: 'Hello post', publicationDate: new Date(Date.UTC(2026, 0, 10)), publishedAt: new Date(Date.UTC(2026, 0, 10)), tags: [], content: [] },
      update: {},
    });

    const articles = await fetchMergedFeedItems(storage, 'site-a', 'ARTICLE', 'https://x.example', assetUrl, noWarn);
    const faqs = await fetchMergedFeedItems(storage, 'site-a', 'FAQ', 'https://x.example', assetUrl, noWarn);
    const all = await fetchMergedFeedItems(storage, 'site-a', undefined, 'https://x.example', assetUrl, noWarn);

    expect(articles.map(entry => entry.slug)).toEqual(['/blog/hello', 'new', 'old']);
    expect(articles[0].url).toBe('https://x.example/blog/hello');
    expect(faqs.map(entry => entry.slug)).toEqual(['faq']);
    expect(all).toHaveLength(4);
  });

  it('raises no warning when no post exists under another site id', async () => {
    const storage = await seeded();
    const warnings: unknown[] = [];

    await fetchMergedFeedItems(storage, 'site-a', undefined, 'https://x.example', assetUrl, (...args) => warnings.push(args));

    expect(warnings).toEqual([]);
  });

  it('caps the list at 50 and warns about posts that exist under another site id', async () => {
    const storage = createFileStorage(memoryFileStore());
    for (let index = 0; index < 55; index++) {
      await storage.cmsArtifact.create({ data: { contentType: 'ARTICLE', title: `t${index}`, slug: `s${index}`, status: 'VERIFIED', tags: [], organizationId: 'site-a', publishedAt: new Date(Date.UTC(2026, 0, 1) + index * 1000) } });
    }
    await storage.cmsPublisherPost.upsert({
      where: { organizationId_siteId_route: { organizationId: 'site-a', siteId: 'other-site', route: '/x' } },
      create: { contentItemId: 'p2', organizationId: 'site-a', siteId: 'other-site', destinationId: 'd', route: '/x', status: 'PUBLISHED', title: 'T', publicationDate: new Date(), publishedAt: new Date(), tags: [], content: [] },
      update: {},
    });
    const warnings: Array<Record<string, unknown>> = [];

    const items = await fetchMergedFeedItems(storage, 'site-a', undefined, 'https://x.example', assetUrl, (_message, context) => warnings.push(context));

    expect(items).toHaveLength(50);
    expect(warnings).toEqual([{ organizationId: 'site-a', otherSiteCount: 1 }]);
  });
});
