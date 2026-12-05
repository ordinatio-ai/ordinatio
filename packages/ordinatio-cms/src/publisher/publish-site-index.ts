// ===========================================
// CMS PUBLISHER — Site index + feed queries
// ===========================================
// Produces the SAME two shared output shapes the existing SSG pipeline
// already uses for CmsView content — `SiteIndex` (ssg/builder.ts's
// buildSiteIndex) and `FeedItem` (feeds/feed-generator.ts's
// generateRSS/generateJSONFeed) — but queried from CmsPublisherPost instead
// of CmsView/CmsArtifact. This is the reuse point for Task #84's own
// acceptance criteria ("an updated sitemap entry, and an updated feed
// entry"): a route wiring sitemap.xml/feeds together (Task #85) can merge
// this module's output with buildSiteIndex/getFeedItems's output using the
// SAME shapes, without either existing function ever being touched.
//
// Both queries are organizationId-scoped (this subsystem's own seam
// contract, standards.md) — buildPublisherFeedItems additionally fixes the
// pre-existing gap noted for the CmsArtifact-based getFeedItems (no
// organizationId filter there at all, out of THIS task's scope to fix on
// that function, but not repeated here).
// ===========================================
// DEPENDS ON: ../ssg/builder (SiteIndex type), ../feeds/feed-generator
// (FeedItem type), ./content-item (ContentBlock — content column's real
// shape), ./publish-content-render (renderContentBlocks — same per-block
// dispatch createOrReplacePost's own page render uses, so a feed entry's
// body and the live page's body can never diverge into two implementations)
// USED BY: ./publish-engine.ts (createOrReplacePost's own test proves both
// read the row it just wrote), apps/web/src/app/api/cms/feeds/route.ts
// (getPublisherFeedItems, Task #101), apps/public-site/scripts/build.ts
// (queryPublishedPublisherPosts, Task #101 — the static build's own
// full-row read)
// ===========================================

import { ModuleError } from '@ordinatio/errors';
import type { SiteIndex } from '../ssg/builder';
import type { FeedItem } from '../feeds/feed-generator';
import type { ContentBlock } from './content-item';
import { renderContentBlocks, validateContentBlockUrls, defaultResolveAsset } from './publish-content-render';

/**
 * Exported (Task #101) so a build-time consumer (apps/public-site/scripts/
 * build.ts) can read full rows for RENDERING, not just the SiteIndex/
 * FeedItem shapes this file's own two exported functions already produce.
 * `metadata` was added the same day (Task #101) — every field below was
 * ALREADY present on every real Prisma `findMany` result before this
 * change (this file's own query has never used a `select` clause), this
 * interface was simply narrower than reality until a caller needed the
 * missing field. Structurally a superset of `publish-content-render.ts`'s
 * `PublisherPostRowForContentItem` — a row fetched here satisfies that
 * interface with no cast.
 */
export interface PublisherPostRow {
  contentItemId: string;
  route: string;
  title: string | null;
  subtitle: string | null;
  status: 'DRAFT' | 'PUBLISHED';
  content: unknown;
  metadata: unknown;
  tags: string[];
  publicationDate: Date;
  publishedAt: Date | null;
  updatedAt: Date;
}

export interface PublisherQueryPrismaLike {
  cmsPublisherPost: {
    findMany: (args: {
      where: { organizationId: string; siteId: string; status: 'PUBLISHED' };
      orderBy?: Record<string, unknown> | Record<string, unknown>[];
      take?: number;
    }) => Promise<PublisherPostRow[]>;
    count: (args: {
      where: { organizationId: string; siteId: { not: string }; status: 'PUBLISHED' };
    }) => Promise<number>;
  };
}

/**
 * WorldClass finding: this exact query was previously duplicated between
 * `buildPublisherSiteIndex` and `getPublisherFeedItems` — a future
 * where-clause or ordering change would need to be made in two places
 * (Rule: "Duplicated logic — extract to a shared function"). Both now call
 * this one query. Exported (Task #101) as the THIRD caller,
 * apps/public-site/scripts/build.ts, needs the full rows for rendering —
 * see `PublisherPostRow`'s own doc comment for why exporting this query
 * (rather than build.ts re-deriving an equivalent one against the raw
 * Prisma client) is the correct reuse point, not a new duplication.
 *
 * `take` is OPTIONAL and unused by `buildPublisherSiteIndex` (a sitemap
 * must list every published route — capping it would silently drop real
 * pages), matching its own precedent `buildSiteIndex` (ssg/builder.ts),
 * which is genuinely unbounded too. `getPublisherFeedItems` DOES pass one
 * — WorldClass finding (cycle 3): an earlier version of this comment
 * claimed BOTH `buildSiteIndex` AND `getFeedItems` (feed-queries.ts) shared
 * this "identical unbounded shape," used to justify deferring pagination
 * here entirely. That was only half true — `getFeedItems` already takes a
 * real `take: maxItems` (default 50) and always has. `getPublisherFeedItems`
 * is the direct analog of `getFeedItems`, not of `buildSiteIndex`, so it
 * adopts that SAME existing pattern rather than inventing a third one.
 * build.ts's own static-build caller also omits `take` — same reasoning as
 * `buildPublisherSiteIndex`: a build must render EVERY published post, not
 * a capped sample.
 */
export async function queryPublishedPublisherPosts(
  db: PublisherQueryPrismaLike,
  organizationId: string,
  siteId: string,
  take?: number,
): Promise<PublisherPostRow[]> {
  return db.cmsPublisherPost.findMany({
    where: { organizationId, siteId, status: 'PUBLISHED' },
    // WorldClass Task #101 cycle-6 finding: `publishedAt DESC` alone has no
    // stable tie-break — unlike JS's Array.prototype.sort (contractually
    // stable since ES2019, which cms-feed-items.ts's mergeFeedItems relies
    // on), Postgres's ORDER BY with no secondary key has UNSPECIFIED order
    // for tied values, and is not guaranteed to match insertion order
    // across query plans or after autovacuum. Two posts published on the
    // same batch/day (a realistic scenario) would otherwise sort
    // non-deterministically — affecting which one a route-collision error
    // names, and making build.db.test.ts's real-DB collision test's exact
    // assertion unfalsifiable in the Rule 18 sense. `contentItemId` is
    // always present and stable, so it's a safe, deterministic tie-breaker.
    orderBy: [{ publishedAt: 'desc' }, { contentItemId: 'asc' }],
    ...(take !== undefined ? { take } : {}),
  });
}

/**
 * All PUBLISHED posts for (organizationId, siteId), shaped as a `SiteIndex`
 * — the exact interface `buildSiteIndex` (ssg/builder.ts) already returns
 * for CmsView routes, so a caller merging both into one sitemap treats them
 * identically.
 */
export async function buildPublisherSiteIndex(
  db: PublisherQueryPrismaLike,
  organizationId: string,
  siteId: string,
): Promise<SiteIndex> {
  const rows = await queryPublishedPublisherPosts(db, organizationId, siteId);

  return {
    routes: rows.map(row => ({
      route: row.route,
      title: row.title ?? '',
      template: 'default',
      publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    })),
    totalPages: rows.length,
    builtAt: new Date().toISOString(),
  };
}

/**
 * All PUBLISHED posts for (organizationId, siteId), shaped as `FeedItem[]`
 * — the exact interface `generateRSS`/`generateJSONFeed` (feed-generator.ts)
 * already consume, so a caller can hand this straight to either generator.
 * `bodyHtml` is rendered from the row's stored `content` JSON via the SAME
 * `renderContentBlocks` dispatch the live page uses (publish-content-render.ts)
 * — a feed entry's body and the page's body can never independently drift.
 *
 * ONE deliberate difference from the live page: this renders the FULL
 * content array, including the first image block that `buildPublisherPageData`
 * promotes to `article-detail`'s separate hero slot (and excludes from ITS
 * bodyHtml to avoid rendering it twice on one page). A feed has no separate
 * hero-image UI — every image belongs inline in the body — so a feed
 * reader seeing the same image the live page shows as a hero, ALSO inline
 * in the body, is the correct behavior for a feed, not a rendering bug.
 *
 * PER-ROW ISOLATION (WorldClass finding): `row.content` is an unvalidated
 * `as ContentBlock[]` cast off opaque JSON (content-item.ts explicitly
 * disclaims runtime validation) rendered through `renderContentBlocks`,
 * which now throws CMS_317 for a genuinely malformed block. Without a
 * per-row try/catch, ONE bad row (a future schema drift, a hand-edited
 * row) would throw out of the whole `.map()`, breaking feed generation for
 * every OTHER post too. A malformed row is logged and skipped — the rest
 * of the feed still builds.
 *
 * URL RE-VALIDATION (WorldClass finding, cycle 2): `createOrReplacePost`
 * already validates every link/video URL before a row is EVER written
 * (buildPublisherPageData calls `validateContentBlockUrls`), but this
 * function reads that same stored `content` back through a SEPARATE code
 * path with no independent check of its own — `renderContentBlock` only
 * `escapeHtml()`s a link/video url into an href attribute, which stops
 * HTML injection but does nothing about an unsafe SCHEME
 * (`javascript:`, etc.). Nothing reachable today can write an unsafe URL
 * into this table, but a boundary this function doesn't control (a future
 * admin tool, bulk import, or migration script writing directly to
 * `CmsPublisherPost`) could. Defense in depth: re-validate here too,
 * treating a row with an unsafe URL the same as a structurally malformed
 * one — skip and log, don't let it reach `renderContentBlocks` at all.
 */
export function toFeedItems(
  rows: PublisherPostRow[],
  resolveAsset: (assetId: string) => string = defaultResolveAsset,
): FeedItem[] {
  const items: FeedItem[] = [];
  for (const row of rows) {
    try {
      // Trusted `as` cast off opaque JSON — same reasoning as
      // publish-content-render.ts's contentItemFromPublisherPostRow (see its
      // doc comment for why this is safe: createOrReplacePost already
      // validated the shape via ContentItemSchema before this row could
      // exist), not re-derived here a second time.
      const blocks = row.content as ContentBlock[];
      validateContentBlockUrls(blocks);
      items.push({
        id: row.contentItemId,
        title: row.title ?? '',
        slug: row.route,
        contentType: 'ARTICLE',
        summary: row.subtitle,
        bodyHtml: renderContentBlocks(blocks, resolveAsset),
        authorName: null,
        publishedAt: (row.publishedAt ?? row.publicationDate).toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        tags: row.tags,
      });
    } catch (error) {
      const ref = error instanceof ModuleError ? error.ref : 'unknown';
      console.error(
        `[@ordinatio/cms] Skipping malformed CmsPublisherPost row (contentItemId=${row.contentItemId}) from feed generation — ref ${ref}:`,
        error,
      );
    }
  }
  return items;
}

/**
 * Convenience wrapper: query + map in one call, matching `getFeedItems`'s
 * own single-async-function shape (feed-queries.ts) — including its
 * `maxItems` default of 50, the same real pagination `getFeedItems` already
 * uses for the identical feed-shaped output (see `queryPublishedPublisherPosts`'s doc
 * comment for why this function, specifically, adopts it).
 */
export async function getPublisherFeedItems(
  db: PublisherQueryPrismaLike,
  organizationId: string,
  siteId: string,
  resolveAsset?: (assetId: string) => string,
  maxItems = 50,
): Promise<FeedItem[]> {
  const rows = await queryPublishedPublisherPosts(db, organizationId, siteId, maxItems);
  return toFeedItems(rows, resolveAsset);
}

/**
 * WorldClass Task #101 remediation (cycle 1, Vibes severity 6): a real,
 * distinct `siteId` per organization IS a supported concept — the external
 * Publisher API (`apps/web/src/lib/publisher-auth.ts`, Task #85) resolves
 * `siteId` independently from `organizationId` off the calling API key's own
 * metadata, and `scripts/create-publisher-api-key.ts` requires `siteId` as a
 * separate, mandatory argument. `CmsPublisherPost`'s own
 * `@@unique([organizationId, siteId, route])` was designed for multi-site-
 * per-org from Task #82. Neither the static build (`build-publisher.ts`) nor
 * the merged feed (`api/cms/feeds/route.ts`) can actually SERVE more than
 * one site per org today — no per-site base-URL/deployment concept exists
 * anywhere in this codebase's build or serving infrastructure. Building
 * real multi-site serving is out of scope here; this function exists so
 * that gap is DETECTABLE rather than silent — any organization that
 * publishes through an API key with a real, distinct `siteId` would
 * otherwise have that content vanish from both dist/ and the feed with zero
 * signal anywhere. Callers should log a clear warning when this returns > 0.
 */
export async function countPublishedPostsAtOtherSites(
  db: PublisherQueryPrismaLike,
  organizationId: string,
  siteId: string,
): Promise<number> {
  return db.cmsPublisherPost.count({
    where: { organizationId, siteId: { not: siteId }, status: 'PUBLISHED' },
  });
}
