import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildPublisherSiteIndex,
  toFeedItems,
  getPublisherFeedItems,
  queryPublishedPublisherPosts,
  countPublishedPostsAtOtherSites,
  type PublisherQueryPrismaLike,
} from './publish-site-index';
import type { ContentBlock } from './content-item';

afterEach(() => {
  vi.restoreAllMocks();
});

function makeRow(overrides: Record<string, unknown> = {}) {
  return {
    contentItemId: 'item-1',
    route: '/notes/item-1',
    title: 'My Post',
    subtitle: 'A subtitle',
    status: 'PUBLISHED' as const,
    content: [{ type: 'text', format: 'plain', text: 'Body' }] as ContentBlock[],
    metadata: null,
    tags: ['tag-a'],
    publicationDate: new Date('2026-08-01T00:00:00.000Z'),
    publishedAt: new Date('2026-08-06T00:00:00.000Z'),
    updatedAt: new Date('2026-08-06T01:00:00.000Z'),
    ...overrides,
  };
}

function makeDb(rows: ReturnType<typeof makeRow>[], otherSiteCount = 0): PublisherQueryPrismaLike {
  return {
    cmsPublisherPost: {
      findMany: async (args) => {
        expect(args.where.status).toBe('PUBLISHED');
        const matched = rows.filter(r => r.route.length > 0);
        return args.take !== undefined ? matched.slice(0, args.take) : matched;
      },
      count: async (args) => {
        expect(args.where.status).toBe('PUBLISHED');
        return otherSiteCount;
      },
    },
  };
}

describe('buildPublisherSiteIndex', () => {
  it('maps rows to SiteIndex routes with route/title/template/publishedAt', async () => {
    const db = makeDb([makeRow()]);
    const index = await buildPublisherSiteIndex(db, 'org-1', 'site-1');
    expect(index.routes).toEqual([
      { route: '/notes/item-1', title: 'My Post', template: 'default', publishedAt: '2026-08-06T00:00:00.000Z' },
    ]);
    expect(index.totalPages).toBe(1);
    expect(typeof index.builtAt).toBe('string');
  });

  it('uses an empty-string title when row.title is null', async () => {
    const db = makeDb([makeRow({ title: null })]);
    const index = await buildPublisherSiteIndex(db, 'org-1', 'site-1');
    expect(index.routes[0].title).toBe('');
  });

  it('sets publishedAt to null when the row has no publishedAt', async () => {
    const db = makeDb([makeRow({ publishedAt: null })]);
    const index = await buildPublisherSiteIndex(db, 'org-1', 'site-1');
    expect(index.routes[0].publishedAt).toBeNull();
  });

  it('returns an empty SiteIndex (totalPages: 0, empty routes) when there are no published rows', async () => {
    const db = makeDb([]);
    const index = await buildPublisherSiteIndex(db, 'org-1', 'site-1');
    expect(index.routes).toEqual([]);
    expect(index.totalPages).toBe(0);
  });

  it('queries with the exact organizationId/siteId/status:PUBLISHED filter passed in', async () => {
    let capturedWhere: unknown;
    const db: PublisherQueryPrismaLike = {
      cmsPublisherPost: {
        findMany: async (args) => {
          capturedWhere = args.where;
          return [];
        },
      },
    };
    await buildPublisherSiteIndex(db, 'org-42', 'site-99');
    expect(capturedWhere).toEqual({ organizationId: 'org-42', siteId: 'site-99', status: 'PUBLISHED' });
  });
});

describe('toFeedItems', () => {
  it('maps a row to a FeedItem with id/title/slug/contentType/summary/authorName/tags', () => {
    const items = toFeedItems([makeRow()]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 'item-1',
      title: 'My Post',
      slug: '/notes/item-1',
      contentType: 'ARTICLE',
      summary: 'A subtitle',
      authorName: null,
      tags: ['tag-a'],
    });
  });

  it('renders bodyHtml from the row content via renderContentBlocks (same dispatch the live page uses)', () => {
    const items = toFeedItems([makeRow({ content: [{ type: 'text', format: 'plain', text: 'Feed body' }] })]);
    expect(items[0].bodyHtml).toBe('<p>Feed body</p>');
  });

  it('uses publishedAt when present, falling back to publicationDate when publishedAt is null', () => {
    const withPublishedAt = toFeedItems([makeRow({ publishedAt: new Date('2026-08-06T00:00:00.000Z') })]);
    expect(withPublishedAt[0].publishedAt).toBe('2026-08-06T00:00:00.000Z');

    const withoutPublishedAt = toFeedItems([makeRow({ publishedAt: null, publicationDate: new Date('2026-08-01T00:00:00.000Z') })]);
    expect(withoutPublishedAt[0].publishedAt).toBe('2026-08-01T00:00:00.000Z');
  });

  it('passes the given resolveAsset through to renderContentBlocks for image blocks', () => {
    const items = toFeedItems(
      [makeRow({ content: [{ type: 'image', assetId: 'a1' }] })],
      (id) => `https://cdn.example.com/${id}`,
    );
    expect(items[0].bodyHtml).toBe('<figure><img src="https://cdn.example.com/a1" alt="" loading="lazy"></figure>');
  });

  it('returns an empty array for an empty row list', () => {
    expect(toFeedItems([])).toEqual([]);
  });

  it('skips a malformed row (unknown ContentBlock type) and still returns every OTHER row — WorldClass per-row isolation fix', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const items = toFeedItems([
      makeRow({ contentItemId: 'good-1', content: [{ type: 'text', format: 'plain', text: 'ok' }] }),
      makeRow({ contentItemId: 'malformed', content: [{ type: 'audio', url: 'x' } as unknown as ContentBlock] }),
      makeRow({ contentItemId: 'good-2', content: [{ type: 'text', format: 'plain', text: 'also ok' }] }),
    ]);
    expect(items.map(i => i.id)).toEqual(['good-1', 'good-2']);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    expect(consoleErrorSpy.mock.calls[0][0]).toContain('malformed');
  });

  it('skips a row with an unsafe URL and still returns every OTHER row — WorldClass defense-in-depth fix (feed read path re-validates independently of the write path)', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const items = toFeedItems([
      makeRow({ contentItemId: 'good-1', content: [{ type: 'text', format: 'plain', text: 'ok' }] }),
      makeRow({ contentItemId: 'unsafe-url', content: [{ type: 'link', url: 'javascript:alert(document.cookie)' }] }),
    ]);
    expect(items.map(i => i.id)).toEqual(['good-1']);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    expect(consoleErrorSpy.mock.calls[0][0]).toContain('unsafe-url');
  });
});

describe('getPublisherFeedItems', () => {
  it('queries then maps in one call, matching getFeedItems\'s single-async-function shape', async () => {
    const db = makeDb([makeRow()]);
    const items = await getPublisherFeedItems(db, 'org-1', 'site-1');
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe('item-1');
    expect(items[0].bodyHtml).toBe('<p>Body</p>');
  });

  it('defaults to maxItems=50 — matching getFeedItems\'s own real pagination default (WorldClass cycle 3 fix)', async () => {
    const manyRows = Array.from({ length: 75 }, (_, i) => makeRow({ contentItemId: `item-${i}`, route: `/notes/item-${i}` }));
    const db = makeDb(manyRows);
    const items = await getPublisherFeedItems(db, 'org-1', 'site-1');
    expect(items).toHaveLength(50);
  });

  it('respects a caller-supplied maxItems override', async () => {
    const manyRows = Array.from({ length: 10 }, (_, i) => makeRow({ contentItemId: `item-${i}`, route: `/notes/item-${i}` }));
    const db = makeDb(manyRows);
    const items = await getPublisherFeedItems(db, 'org-1', 'site-1', undefined, 3);
    expect(items).toHaveLength(3);
  });
});

describe('queryPublishedPublisherPosts (Task #101 — exported for apps/public-site/scripts/build-publisher.ts\'s full-row read)', () => {
  it('returns full rows including metadata — the field this query was previously too narrowly typed to expose', () => {
    const rowWithMetadata = makeRow({ metadata: { ogImageAssetId: 'og-1' } });
    return queryPublishedPublisherPosts(makeDb([rowWithMetadata]), 'org-1', 'site-1').then((rows) => {
      expect(rows).toHaveLength(1);
      expect(rows[0].metadata).toEqual({ ogImageAssetId: 'og-1' });
      expect(rows[0].contentItemId).toBe('item-1');
      expect(rows[0].route).toBe('/notes/item-1');
    });
  });

  it('respects the optional take parameter, matching getPublisherFeedItems\'s own bounded reads', async () => {
    const manyRows = Array.from({ length: 5 }, (_, i) => makeRow({ contentItemId: `item-${i}`, route: `/notes/item-${i}` }));
    const rows = await queryPublishedPublisherPosts(makeDb(manyRows), 'org-1', 'site-1', 2);
    expect(rows).toHaveLength(2);
  });

  it('returns every row (unbounded) when take is omitted', async () => {
    const manyRows = Array.from({ length: 5 }, (_, i) => makeRow({ contentItemId: `item-${i}`, route: `/notes/item-${i}` }));
    const rows = await queryPublishedPublisherPosts(makeDb(manyRows), 'org-1', 'site-1');
    expect(rows).toHaveLength(5);
  });

  // WorldClass Task #101 cycle-6 finding: `orderBy: { publishedAt: 'desc' }`
  // alone has no stable tie-break — Postgres's ORDER BY with no secondary
  // key has UNSPECIFIED order for tied values (unlike JS's Array.sort,
  // contractually stable since ES2019). Two posts published on the same
  // batch/day would otherwise sort non-deterministically. B7 target: revert
  // orderBy to the single-key `{ publishedAt: 'desc' }` and this test
  // fails (the second array element would no longer assert a
  // contentItemId tie-breaker).
  it('Task #101 cycle-6 fix: orders by publishedAt desc with a stable contentItemId asc tie-breaker', async () => {
    let capturedOrderBy: unknown;
    const db: PublisherQueryPrismaLike = {
      cmsPublisherPost: {
        findMany: async (args) => {
          capturedOrderBy = args.orderBy;
          return [];
        },
        count: async () => 0,
      },
    };
    await queryPublishedPublisherPosts(db, 'org-1', 'site-1');
    expect(capturedOrderBy).toEqual([{ publishedAt: 'desc' }, { contentItemId: 'asc' }]);
  });
});

describe('countPublishedPostsAtOtherSites (WorldClass Task #101 remediation, cycle 1 — detects the multi-site gap rather than leaving it silent)', () => {
  it('Task #101 acceptance criteria: queries with siteId NOT EQUAL to the given siteId, scoped to organizationId + PUBLISHED', async () => {
    let capturedWhere: unknown;
    const db: PublisherQueryPrismaLike = {
      cmsPublisherPost: {
        findMany: async () => [],
        count: async (args) => {
          capturedWhere = args.where;
          return 0;
        },
      },
    };
    await countPublishedPostsAtOtherSites(db, 'org-1', 'site-1');
    expect(capturedWhere).toEqual({ organizationId: 'org-1', siteId: { not: 'site-1' }, status: 'PUBLISHED' });
  });

  it('returns the real count from the db — B7 target: hardcode a return of 0 and this fails', async () => {
    const count = await countPublishedPostsAtOtherSites(makeDb([], 7), 'org-1', 'site-1');
    expect(count).toBe(7);
  });

  it('returns 0 when no posts exist at a different site', async () => {
    const count = await countPublishedPostsAtOtherSites(makeDb([], 0), 'org-1', 'site-1');
    expect(count).toBe(0);
  });
});

describe('buildPublisherSiteIndex — no pagination (WorldClass cycle 3: unlike getPublisherFeedItems, this must list EVERY published route)', () => {
  it('returns all rows even when there are more than 50 — a sitemap must never silently drop real pages', async () => {
    const manyRows = Array.from({ length: 75 }, (_, i) => makeRow({ contentItemId: `item-${i}`, route: `/notes/item-${i}` }));
    const db = makeDb(manyRows);
    const index = await buildPublisherSiteIndex(db, 'org-1', 'site-1');
    expect(index.totalPages).toBe(75);
    expect(index.routes).toHaveLength(75);
  });
});
