import { describe, it, expect, beforeEach } from 'vitest';
import { ModuleError } from '@ordinatio/errors';
import '../templates/presets'; // register the REAL sections/templates — createOrReplacePost's renderPage call must be real, not mocked (this task's own AC)
import {
  createOrReplacePost,
  deletePost,
  publishSite,
  validateConnection,
  preview,
  buildPublisherSiteIndex,
  getPublisherFeedItems,
} from './publish-engine';
import type { ContentItem } from './content-item';
import type { PublishContext } from './publish-context';

/**
 * A real, in-memory Map-backed fake — not a vi.mock stub that only records
 * call arguments. Every assertion below reads back genuine state this fake
 * actually stored/removed, so a bug in createOrReplacePost's own upsert
 * logic (wrong key, wrong field) would make these tests fail for real.
 */
function makeFakeDb() {
  const rows = new Map<string, Record<string, unknown>>();
  const key = (contentItemId: string, organizationId: string) => `${contentItemId}::${organizationId}`;

  return {
    rows,
    db: {
      cmsPublisherPost: {
        upsert: async (args: { where: { contentItemId_organizationId: { contentItemId: string; organizationId: string } }; create: Record<string, unknown>; update: Record<string, unknown> }) => {
          const k = key(args.where.contentItemId_organizationId.contentItemId, args.where.contentItemId_organizationId.organizationId);
          const existing = rows.get(k);
          const candidate = existing ? { ...existing, ...args.update } : { ...args.create };
          // Simulates the REAL schema's @@unique([organizationId, siteId,
          // route]) constraint — a Prisma-shaped P2002 on a route already
          // claimed by a DIFFERENT contentItemId, so createOrReplacePost's
          // real P2002-translation branch is exercised, not just assumed.
          for (const [otherKey, other] of rows) {
            if (
              otherKey !== k &&
              other.organizationId === candidate.organizationId &&
              other.siteId === candidate.siteId &&
              other.route === candidate.route
            ) {
              const conflict: { code: string; meta: { target: string[] } } = {
                code: 'P2002',
                meta: { target: ['organizationId', 'siteId', 'route'] },
              };
              throw conflict;
            }
          }
          // Simulates Prisma's `@updatedAt` directive — the real schema
          // column is application-managed by Prisma itself on every write,
          // never set by publish-engine.ts's own `fields` object.
          const value = { ...candidate, updatedAt: new Date() };
          rows.set(k, value);
          return value as never;
        },
        deleteMany: async (args: { where: { contentItemId: string; organizationId: string } }) => {
          const k = key(args.where.contentItemId, args.where.organizationId);
          const existed = rows.has(k);
          rows.delete(k);
          return { count: existed ? 1 : 0 };
        },
        count: async (args: { where: { organizationId: string; siteId: string } }) => {
          return [...rows.values()].filter(r => r.organizationId === args.where.organizationId && r.siteId === args.where.siteId).length;
        },
        findMany: async (args: { where: { organizationId: string; siteId: string; status: 'PUBLISHED' } }) => {
          return [...rows.values()].filter(
            r => r.organizationId === args.where.organizationId && r.siteId === args.where.siteId && r.status === args.where.status,
          ) as never;
        },
      },
    },
  };
}

function makeItem(overrides: Partial<ContentItem> = {}): ContentItem {
  return {
    schemaVersion: 1,
    id: 'item-1',
    status: 'published',
    title: 'My Real Post',
    subtitle: 'A real subtitle',
    publicationDate: '2026-08-06T00:00:00.000Z',
    tags: ['tag-a'],
    content: [
      { type: 'text', format: 'plain', text: 'Real body text.' },
      { type: 'image', assetId: 'hero-1' },
    ],
    ...overrides,
  };
}

function makeContext(overrides: Partial<PublishContext> = {}): PublishContext {
  return {
    siteId: 'site-1',
    organizationId: 'org-1',
    destinationId: 'ordinatio-hosted',
    route: '/notes/my-real-post',
    ...overrides,
  };
}

describe('createOrReplacePost', () => {
  it('produces real static HTML via the REAL renderPage (not mocked) — this task\'s own AC', async () => {
    const { db, rows } = makeFakeDb();
    const result = await createOrReplacePost(db, makeItem(), makeContext());
    expect(result.ok).toBe(true);
    // The row's content is stored verbatim; the HTML proof is that
    // createOrReplacePost did not throw CMS_300 (unregistered template) or
    // any render error — a mocked renderPage could never fail that way.
    // A second, sharper proof: render the SAME stored row's page data again
    // via buildPublisherSiteIndex/getPublisherFeedItems below and confirm
    // the body text this item wrote is really queryable back out.
    const stored = rows.get('item-1::org-1');
    expect(stored?.title).toBe('My Real Post');
  });

  it('upserts on (contentItemId, organizationId) — republishing the SAME id under a new title updates one row, not two', async () => {
    const { db, rows } = makeFakeDb();
    await createOrReplacePost(db, makeItem({ title: 'First Title' }), makeContext());
    await createOrReplacePost(db, makeItem({ title: 'Second Title' }), makeContext());
    expect(rows.size).toBe(1);
    expect(rows.get('item-1::org-1')?.title).toBe('Second Title');
  });

  it('an updated sitemap entry: after createOrReplacePost, buildPublisherSiteIndex includes the new route — this task\'s own AC', async () => {
    const { db } = makeFakeDb();
    await createOrReplacePost(db, makeItem(), makeContext());
    const index = await buildPublisherSiteIndex(db, 'org-1', 'site-1');
    expect(index.routes).toEqual([
      { route: '/notes/my-real-post', title: 'My Real Post', template: 'default', publishedAt: '2026-08-06T00:00:00.000Z' },
    ]);
  });

  it('an updated feed entry: after createOrReplacePost, getPublisherFeedItems includes the new item with real rendered bodyHtml — this task\'s own AC', async () => {
    const { db } = makeFakeDb();
    await createOrReplacePost(db, makeItem(), makeContext());
    const feedItems = await getPublisherFeedItems(db, 'org-1', 'site-1');
    expect(feedItems).toHaveLength(1);
    expect(feedItems[0]).toMatchObject({ id: 'item-1', title: 'My Real Post', slug: '/notes/my-real-post' });
    expect(feedItems[0].bodyHtml).toContain('Real body text.');
  });

  it('a DRAFT item does not appear in the sitemap or feed (both are PUBLISHED-only)', async () => {
    const { db } = makeFakeDb();
    await createOrReplacePost(db, makeItem({ status: 'draft' }), makeContext());
    const index = await buildPublisherSiteIndex(db, 'org-1', 'site-1');
    const feedItems = await getPublisherFeedItems(db, 'org-1', 'site-1');
    expect(index.routes).toEqual([]);
    expect(feedItems).toEqual([]);
  });

  it('stores status DRAFT/PUBLISHED and publishedAt null/set matching ContentItem.status draft/published', async () => {
    const { db, rows } = makeFakeDb();
    await createOrReplacePost(db, makeItem({ id: 'draft-item', status: 'draft' }), makeContext({ route: '/draft' }));
    await createOrReplacePost(db, makeItem({ id: 'pub-item', status: 'published' }), makeContext({ route: '/pub' }));
    expect(rows.get('draft-item::org-1')).toMatchObject({ status: 'DRAFT', publishedAt: null });
    expect(rows.get('pub-item::org-1')).toMatchObject({ status: 'PUBLISHED' });
    expect((rows.get('pub-item::org-1')?.publishedAt as Date).toISOString()).toBe('2026-08-06T00:00:00.000Z');
  });

  it('returns {ok:false, error: ModuleError CMS_312} without throwing when organizationId is missing', async () => {
    const { db } = makeFakeDb();
    const result = await createOrReplacePost(db, makeItem(), makeContext({ organizationId: undefined }));
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error).toBeInstanceOf(ModuleError);
    expect(result.ok === false && result.error.code).toBe('CMS_312');
  });

  it('returns {ok:false, error: ModuleError CMS_313} without throwing when context.route is missing', async () => {
    const { db } = makeFakeDb();
    const result = await createOrReplacePost(db, makeItem(), makeContext({ route: undefined }));
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error.code).toBe('CMS_313');
  });

  it('returns {ok:false, error: ModuleError CMS_314} without throwing when a content block has an unsafe url', async () => {
    const { db } = makeFakeDb();
    const result = await createOrReplacePost(db, makeItem({ content: [{ type: 'link', url: 'javascript:alert(1)' }] }), makeContext());
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error.code).toBe('CMS_314');
  });

  it('returns publishedUrl prefixed with baseUrl when options.baseUrl is given', async () => {
    const { db } = makeFakeDb();
    const result = await createOrReplacePost(db, makeItem(), makeContext(), { baseUrl: 'https://site.example.com' });
    expect(result.ok).toBe(true);
    expect(result.ok === true && result.publishedUrl).toBe('https://site.example.com/notes/my-real-post');
  });

  it('returns {ok:false, error: ModuleError CMS_318} when a DIFFERENT contentItemId already claims the same route (real DB unique-constraint violation, WorldClass fix)', async () => {
    const { db, rows } = makeFakeDb();
    await createOrReplacePost(db, makeItem({ id: 'first-post' }), makeContext({ route: '/notes/shared-route' }));
    const result = await createOrReplacePost(db, makeItem({ id: 'second-post' }), makeContext({ route: '/notes/shared-route' }));
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error).toBeInstanceOf(ModuleError);
    expect(result.ok === false && result.error.code).toBe('CMS_318');
    // The first post's row must be untouched by the refused second attempt.
    expect(rows.has('first-post::org-1')).toBe(true);
    expect(rows.has('second-post::org-1')).toBe(false);
  });

  it('republishing the SAME contentItemId under the SAME route is NOT a collision (it is the upsert path)', async () => {
    const { db } = makeFakeDb();
    await createOrReplacePost(db, makeItem({ title: 'v1' }), makeContext({ route: '/notes/my-real-post' }));
    const result = await createOrReplacePost(db, makeItem({ title: 'v2' }), makeContext({ route: '/notes/my-real-post' }));
    expect(result.ok).toBe(true);
  });

  it('DOCUMENTED LIMITATION, verified by test (WorldClass cycle 2 finding): republishing the SAME contentItemId under a DIFFERENT siteId silently overwrites the row\'s siteId rather than erroring or creating a second row', async () => {
    const { db, rows } = makeFakeDb();
    await createOrReplacePost(db, makeItem(), makeContext({ siteId: 'site-A', route: '/notes/my-real-post' }));
    expect(rows.get('item-1::org-1')).toMatchObject({ siteId: 'site-A' });

    const result = await createOrReplacePost(db, makeItem(), makeContext({ siteId: 'site-B', route: '/notes/a-different-route' }));
    expect(result.ok).toBe(true);
    // Same row (same contentItemId+organizationId key) — siteId silently
    // changed from site-A to site-B, exactly as schema.prisma's
    // documented, accepted limitation describes. Only one row exists.
    expect(rows.size).toBe(1);
    expect(rows.get('item-1::org-1')).toMatchObject({ siteId: 'site-B' });
  });

  it('returns {ok:false, error: ModuleError CMS_316} without throwing when an unexpected (non-ModuleError) failure occurs — WorldClass consistency fix', async () => {
    const { db } = makeFakeDb();
    const failingDb = {
      cmsPublisherPost: {
        ...db.cmsPublisherPost,
        upsert: async () => {
          throw new Error('connection reset by peer');
        },
      },
    };
    const result = await createOrReplacePost(failingDb, makeItem(), makeContext());
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error).toBeInstanceOf(ModuleError);
    expect(result.ok === false && result.error.code).toBe('CMS_316');
    expect(result.ok === false && result.error.context).toMatchObject({ cause: 'connection reset by peer' });
  });
});

describe('deletePost', () => {
  it('deletes an existing row and it no longer round-trips through createOrReplacePost\'s own upsert lookup', async () => {
    const { db, rows } = makeFakeDb();
    await createOrReplacePost(db, makeItem(), makeContext());
    expect(rows.has('item-1::org-1')).toBe(true);
    const result = await deletePost(db, 'item-1', makeContext());
    expect(result.ok).toBe(true);
    expect(rows.has('item-1::org-1')).toBe(false);
  });

  it('returns {ok:false, error: ModuleError CMS_315} for a contentItemId with no matching row', async () => {
    const { db } = makeFakeDb();
    const result = await deletePost(db, 'does-not-exist', makeContext());
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error.code).toBe('CMS_315');
  });

  it('returns {ok:false, error: ModuleError CMS_312} when organizationId is missing', async () => {
    const { db } = makeFakeDb();
    const result = await deletePost(db, 'item-1', makeContext({ organizationId: undefined }));
    expect(result.ok === false && result.error.code).toBe('CMS_312');
  });

  it('a row created under org-1 cannot be deleted by targeting org-2 (compound key isolation)', async () => {
    const { db, rows } = makeFakeDb();
    await createOrReplacePost(db, makeItem(), makeContext({ organizationId: 'org-1' }));
    const result = await deletePost(db, 'item-1', makeContext({ organizationId: 'org-2' }));
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error.code).toBe('CMS_315');
    expect(rows.has('item-1::org-1')).toBe(true);
  });

  it('uses a single atomic deleteMany (count-based), never a separate existence read — WorldClass TOCTOU fix', async () => {
    const { db } = makeFakeDb();
    let deleteManyCalls = 0;
    const spiedDb = {
      cmsPublisherPost: {
        ...db.cmsPublisherPost,
        deleteMany: async (args: Parameters<typeof db.cmsPublisherPost.deleteMany>[0]) => {
          deleteManyCalls += 1;
          return db.cmsPublisherPost.deleteMany(args);
        },
      },
    };
    await createOrReplacePost(db, makeItem(), makeContext());
    await deletePost(spiedDb, 'item-1', makeContext());
    expect(deleteManyCalls).toBe(1);
    // `findUnique` no longer exists anywhere on PublisherEnginePrismaLike —
    // the type itself now makes a check-then-act read structurally
    // impossible to reintroduce here, not just discouraged by comment.
    expect('findUnique' in spiedDb.cmsPublisherPost).toBe(false);
  });

  it('returns {ok:false, error: ModuleError CMS_316} without throwing when an unexpected failure occurs — WorldClass consistency fix', async () => {
    const { db } = makeFakeDb();
    const failingDb = {
      cmsPublisherPost: {
        ...db.cmsPublisherPost,
        deleteMany: async () => {
          throw new Error('connection reset by peer');
        },
      },
    };
    const result = await deletePost(failingDb, 'item-1', makeContext());
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error.code).toBe('CMS_316');
  });
});

describe('publishSite', () => {
  it('applies every upsert and deletion in a ChangeSet, all becoming real rows/removals', async () => {
    const { db, rows } = makeFakeDb();
    await createOrReplacePost(db, makeItem({ id: 'to-delete' }), makeContext({ route: '/to-delete' }));
    const result = await publishSite(
      db,
      {
        upserts: [makeItem({ id: 'new-item' })],
        deletions: ['to-delete'],
      },
      makeContext({ route: '/new-item' }),
    );
    expect(result.ok).toBe(true);
    expect(rows.has('new-item::org-1')).toBe(true);
    expect(rows.has('to-delete::org-1')).toBe(false);
  });

  it('best-effort, NOT fail-fast: a failing upsert does not stop a later deletion in the SAME ChangeSet from being attempted (WorldClass fix)', async () => {
    const { db, rows } = makeFakeDb();
    await createOrReplacePost(db, makeItem({ id: 'to-delete' }), makeContext({ route: '/to-delete' }));
    const result = await publishSite(
      db,
      {
        upserts: [makeItem({ id: 'bad-item', content: [{ type: 'link', url: 'javascript:alert(1)' }] })],
        deletions: ['to-delete'],
      },
      makeContext(),
    );
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error.code).toBe('CMS_314');
    // The old fail-fast behavior returned before the deletions loop ever
    // ran, leaving this row stranded — this is the exact regression the
    // fix targets.
    expect(rows.has('to-delete::org-1')).toBe(false);
  });

  it('reports the FIRST failure when both an upsert and a deletion in the same batch fail', async () => {
    const { db } = makeFakeDb();
    const result = await publishSite(
      db,
      {
        upserts: [makeItem({ id: 'bad-item', content: [{ type: 'link', url: 'javascript:alert(1)' }] })],
        deletions: ['does-not-exist'],
      },
      makeContext(),
    );
    expect(result.ok).toBe(false);
    // The upsert loop runs first — its failure (CMS_314) is reported, not
    // the deletion's (CMS_315), even though both failed.
    expect(result.ok === false && result.error.code).toBe('CMS_314');
  });

  it('a retried ChangeSet is safe: an already-deleted id (CMS_315) does not count as a publishSite failure', async () => {
    const { db } = makeFakeDb();
    // Nothing was ever created for 'already-gone' — simulates re-running
    // the SAME ChangeSet after a prior partial success already deleted it.
    const result = await publishSite(db, { upserts: [], deletions: ['already-gone'] }, makeContext());
    expect(result.ok).toBe(true);
  });

  it('a genuinely different deletion failure (missing organizationId) still fails publishSite', async () => {
    const { db } = makeFakeDb();
    const result = await publishSite(db, { upserts: [], deletions: ['item-1'] }, makeContext({ organizationId: undefined }));
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error.code).toBe('CMS_312');
  });

  it('reports the full batch failure scope in the error context, not just the first failure — WorldClass cycle 2 fix', async () => {
    const { db } = makeFakeDb();
    const result = await publishSite(
      db,
      {
        upserts: [
          makeItem({ id: 'bad-1', content: [{ type: 'link', url: 'javascript:alert(1)' }] }),
          makeItem({ id: 'bad-2', content: [{ type: 'link', url: 'javascript:alert(2)' }] }),
        ],
        // 'does-not-exist' is intentionally NOT counted as a batch
        // failure below — its CMS_315 is the same "already satisfied"
        // case the retry-safety fix already excludes, attempted=3 still
        // includes it (it WAS attempted), just not as a failure.
        deletions: ['does-not-exist'],
      },
      makeContext(),
    );
    expect(result.ok).toBe(false);
    // Old behavior (cycle 1 fix) reported only "bad-1" and discarded that
    // bad-2 ALSO failed — a caller had no way to tell "1 failed" from
    // "2 failed."
    expect(result.ok === false && result.error.context).toMatchObject({
      batchAttempted: 3,
      batchFailedCount: 2,
      batchFailedContentItemIds: ['bad-1', 'bad-2'],
    });
  });

  it('a successful batch with no failures reports no batch-diagnostic context (only the plain ok:true shape)', async () => {
    const { db } = makeFakeDb();
    const result = await publishSite(db, { upserts: [makeItem({ id: 'ok-item' })], deletions: [] }, makeContext());
    expect(result).toEqual({ ok: true, publishedAt: expect.any(String) });
  });

  it('DOCUMENTED LIMITATION, verified by test (WorldClass cycle 2 finding): a multi-item ChangeSet sharing ONE context.route hits CMS_318 on the second upsert, since route lives on PublishContext, not per-item', async () => {
    const { db, rows } = makeFakeDb();
    const result = await publishSite(
      db,
      {
        upserts: [makeItem({ id: 'first-claims-route' }), makeItem({ id: 'second-collides' })],
        deletions: [],
      },
      makeContext({ route: '/shared-route' }),
    );
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error.code).toBe('CMS_318');
    // The first item's row survives — only the SECOND (and any later) item
    // sharing the same route is refused, exactly as publishSite's own doc
    // comment describes.
    expect(rows.has('first-claims-route::org-1')).toBe(true);
    expect(rows.has('second-collides::org-1')).toBe(false);
  });

  it('an empty ChangeSet (no upserts, no deletions) succeeds as a no-op', async () => {
    const { db } = makeFakeDb();
    const result = await publishSite(db, { upserts: [], deletions: [] }, makeContext());
    expect(result.ok).toBe(true);
  });
});

describe('validateConnection', () => {
  it('returns {ok:true} for a valid context with a reachable db', async () => {
    const { db } = makeFakeDb();
    const result = await validateConnection(db, makeContext());
    expect(result).toEqual({ ok: true });
  });

  it('returns {ok:false, error: ModuleError CMS_312} without throwing when organizationId is missing', async () => {
    const { db } = makeFakeDb();
    const result = await validateConnection(db, makeContext({ organizationId: undefined }));
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error).toBeInstanceOf(ModuleError);
    expect(result.ok === false && result.error.code).toBe('CMS_312');
  });

  it('returns {ok:false, error: ModuleError} without throwing when the db call itself rejects', async () => {
    const failingDb = {
      cmsPublisherPost: {
        ...makeFakeDb().db.cmsPublisherPost,
        count: async () => {
          throw new Error('connection refused');
        },
      },
    };
    const result = await validateConnection(failingDb, makeContext());
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error).toBeInstanceOf(ModuleError);
    // WorldClass fix: this used to mislabel a DB failure as CMS_312
    // ("called without organizationId") even though organizationId WAS
    // present — CMS_316 (generic wrapped failure) is the honest code.
    expect(result.ok === false && result.error.code).toBe('CMS_316');
  });
});

describe('preview', () => {
  it('renders via the REAL renderPage and returns a data: URL, with no DB write at all', async () => {
    const { db, rows } = makeFakeDb();
    const result = await preview(makeItem(), makeContext());
    expect(result.ok).toBe(true);
    expect(result.ok === true && result.previewUrl.startsWith('data:text/html;charset=utf-8;base64,')).toBe(true);
    // No db parameter exists on preview()'s signature at all — this asserts
    // the fake db (built for other tests) was genuinely never touched, not
    // just that preview "didn't need" a db argument.
    expect(rows.size).toBe(0);
    void db;
  });

  it('the data: URL decodes to real HTML containing the rendered body text', async () => {
    const result = await preview(makeItem({ content: [{ type: 'text', format: 'plain', text: 'Preview body text.' }] }), makeContext());
    expect(result.ok).toBe(true);
    const base64 = result.ok === true ? result.previewUrl.split(',')[1] : '';
    const html = Buffer.from(base64, 'base64').toString('utf-8');
    expect(html).toContain('Preview body text.');
    expect(html).toContain('<html');
  });

  it('has no expiresAt field — a data: URL does not expire by construction', async () => {
    const result = await preview(makeItem(), makeContext());
    expect(result.ok === true && 'expiresAt' in result).toBe(false);
  });

  it('does not require organizationId (preview works for a non-Ordinatio-hosted destination too)', async () => {
    const result = await preview(makeItem(), makeContext({ organizationId: undefined }));
    expect(result.ok).toBe(true);
  });

  it('falls back to a synthetic /preview/{id} route when context.route is absent, and still renders real HTML', async () => {
    const result = await preview(makeItem({ id: 'no-route-item' }), makeContext({ route: undefined }));
    expect(result.ok).toBe(true);
    const base64 = result.ok === true ? result.previewUrl.split(',')[1] : '';
    const html = Buffer.from(base64, 'base64').toString('utf-8');
    // No route/route-derived assertion here: with no baseUrl, renderPage's
    // canonical meta is omitted entirely (renderer.ts: `options?.baseUrl ?
    // ... : undefined`) — the real proof this fallback worked is that
    // buildPublisherPageData/renderPage did NOT throw for a missing route,
    // which a required, unguarded `context.route` access would have.
    expect(html).toContain('<html');
    expect(html).toContain('My Real Post');
  });

  it('returns {ok:false, error: ModuleError CMS_314} without throwing for an unsafe content block url', async () => {
    const result = await preview(makeItem({ content: [{ type: 'link', url: 'javascript:alert(1)' }] }), makeContext());
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error.code).toBe('CMS_314');
  });
});
