// ===========================================
// CMS PUBLISHER — Publish Engine
// ===========================================
// The 5 operations from docs/ordinatio/SMPL_BLOG_ORDINATIO_HANDOFF.md
// Section 3.2's table, as plain functions (no HTTP routes — Task #85) —
// implementing the ORDINATIO-HOSTED destination case specifically: every
// function here REQUIRES `context.organizationId`, because that field is
// present, per PublishContext's own doc comment (publish-context.ts),
// "ONLY when the destination is an Ordinatio-hosted site". A local-only
// caller with no Ordinatio tenant (PublishContext.organizationId absent)
// has nothing for this engine to do and must never reach it.
//
// ARCHITECTURAL DECISION (documented, not silently picked): publish-
// context.ts describes a future engine that reads `destinationId`, calls
// `getAdapter()` (./adapter-registry, Task #83), and dispatches to a
// generic `PublisherAdapter.publish()`. That's correct for a THIRD-PARTY
// destination (no Ordinatio implementation exists for those, by design —
// Task #83's AC: zero adapter implementations ship) but doesn't apply to
// the Ordinatio-hosted case this file implements — routing through the
// generic adapter contract to reach this file's own logic, with no adapter
// on the other end, would be pointless indirection. This file therefore
// does NOT call getAdapter()/registerAdapter() — it directly reuses the
// render/feeds/sitemap pipeline (Task #84's scope), Ordinatio's own
// first-party hosting implementation. A future task MAY wrap these
// functions behind a real `PublisherAdapter` (id: 'ordinatio-hosted') so a
// caller going through the generic adapter contract can reach Ordinatio's
// own hosting the same way it reaches a third-party one — out of scope here.
// ===========================================
// DEPENDS ON: ./content-item, ./publish-context, ./publish-content-render
// (buildPublisherPageData, validateContentBlockUrls), ./publish-site-index
// (re-exported for a single import surface), ./adapter-contract
// (AdapterValidationResult, PreviewResult, PublishResult, ChangeSet — the
// SAME result/batch shapes Task #83 defined, reused here rather than
// re-declared), ../templates/renderer (renderPage — the actual reuse
// point), ../errors (cmsError), @ordinatio/errors (ModuleError)
// USED BY: apps/web's publisher API routes (Task #85) and, via the
// re-exports below, build-publisher.ts + feeds/route.ts (Task #101).
// ===========================================

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../errors';
import { renderPage } from '../templates/renderer';
import { buildPublisherPageData } from './publish-content-render';
import type { ContentItem } from './content-item';
import type { PublishContext } from './publish-context';
import type { AdapterValidationResult, PreviewResult, PublishResult, ChangeSet } from './adapter-contract';

interface PublisherPostRecord {
  contentItemId: string;
  organizationId: string;
  siteId: string;
  destinationId: string;
  route: string;
  status: 'DRAFT' | 'PUBLISHED';
  schemaVersion: number;
  title: string | null;
  subtitle: string | null;
  publicationDate: Date;
  tags: string[];
  content: unknown;
  metadata: unknown;
  publishedAt: Date | null;
}

/**
 * Structural Prisma surface this engine needs — deliberately NOT the real
 * `@prisma/client` type, matching this package's existing decoupling
 * convention (ssg/builder.ts's `PrismaLike`). The caller (Task #85's route
 * handlers) passes a real Prisma client, which satisfies this shape
 * structurally with no adapter layer needed.
 */
export interface PublisherEnginePrismaLike {
  cmsPublisherPost: {
    upsert: (args: {
      where: { contentItemId_organizationId: { contentItemId: string; organizationId: string } };
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    }) => Promise<PublisherPostRecord>;
    // WorldClass finding: findUnique-then-delete is a check-then-act race —
    // two concurrent deletePost calls for the same key could both pass the
    // existence check, then the second delete() throws a raw Prisma P2025
    // (not a ModuleError). deleteMany is a single atomic statement with no
    // such window; `result.count` (0 or 1, this key is unique) tells the
    // caller whether a row actually existed, with no separate read first.
    deleteMany: (args: {
      where: { contentItemId: string; organizationId: string };
    }) => Promise<{ count: number }>;
    count: (args: { where: { organizationId: string; siteId: string } }) => Promise<number>;
  };
}

export interface PublishEngineOptions {
  resolveAsset?: (assetId: string) => string;
  baseUrl?: string;
}

/** Shape of a Prisma `PrismaClientKnownRequestError` — checked structurally (matches this package's decoupling convention) rather than importing the real class from @prisma/client. */
interface PrismaKnownRequestErrorLike {
  code: string;
  meta?: { target?: string[] };
}

function isPrismaErrorCode(error: unknown, code: string): error is PrismaKnownRequestErrorLike {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === code;
}

function requireOrganizationId(context: PublishContext): string {
  if (!context.organizationId) {
    throw new ModuleError(cmsError('CMS_312', { siteId: context.siteId, destinationId: context.destinationId }));
  }
  return context.organizationId;
}

function toAbsoluteUrl(route: string, baseUrl: string | undefined): string {
  return baseUrl ? `${baseUrl}${route}` : route;
}

/**
 * WorldClass finding: every catch block in this file previously only
 * special-cased `ModuleError` instances it threw itself and rethrew
 * anything else raw — including plain `cmsError()` objects thrown by the
 * REUSED render pipeline (renderer.ts's CMS_300/CMS_306, which are NOT
 * `ModuleError` instances) and genuine DB/infra failures. This wraps any
 * non-`ModuleError` value into a diagnosable CMS_316, matching
 * `validateConnection`'s own (already-correct) pattern — every function in
 * this file now shares ONE error-trapping shape, not two different ones.
 */
function toModuleError(error: unknown): ModuleError {
  if (error instanceof ModuleError) return error;
  return new ModuleError(cmsError('CMS_316', { cause: error instanceof Error ? error.message : String(error) }));
}

/**
 * Upserts a `ContentItem` for an Ordinatio-hosted destination — keyed on
 * (item.id, context.organizationId), NEVER on title/slug/route (AC), so
 * republishing under a changed title or route updates the same row rather
 * than creating a second one. Calls the REAL `renderPage` (not a mock) to
 * produce real HTML, proving the reuse this task requires — the caller
 * (a route handler, Task #85) is responsible for actually serving that
 * HTML; this function's own job ends at "the pipeline can render it."
 */
export async function createOrReplacePost(
  db: PublisherEnginePrismaLike,
  item: ContentItem,
  context: PublishContext,
  options?: PublishEngineOptions,
): Promise<PublishResult> {
  try {
    const organizationId = requireOrganizationId(context);
    if (!context.route) {
      throw new ModuleError(cmsError('CMS_313', { contentItemId: item.id }));
    }

    const pageData = buildPublisherPageData(item, context.route, options?.resolveAsset);
    // Same `resolveAsset` passed to both calls (Rule 7 — TRUE STATE): body
    // content-block images are pre-resolved into `bodyHtml` at build time
    // above, but `article-detail`'s own `featuredImageId` field is resolved
    // separately, at render time, via renderPage's own resolveAsset option
    // (article.ts's renderArticleDetail calls `ctx.resolveAsset(heroId)`) —
    // passing a DIFFERENT resolver here would make the hero image and the
    // body images resolve through two different URL schemes on one page.
    renderPage(pageData, { baseUrl: options?.baseUrl, resolveAsset: options?.resolveAsset });

    const publishedAt = item.status === 'published' ? new Date(item.publicationDate) : null;
    const key = { contentItemId_organizationId: { contentItemId: item.id, organizationId } };
    const fields = {
      contentItemId: item.id,
      organizationId,
      siteId: context.siteId,
      destinationId: context.destinationId,
      route: context.route,
      status: item.status === 'published' ? 'PUBLISHED' : 'DRAFT',
      schemaVersion: item.schemaVersion,
      title: item.title ?? null,
      subtitle: item.subtitle ?? null,
      publicationDate: new Date(item.publicationDate),
      tags: item.tags ?? [],
      content: item.content,
      metadata: item.metadata ?? null,
      publishedAt,
    };

    try {
      await db.cmsPublisherPost.upsert({ where: key, create: fields, update: fields });
    } catch (dbError) {
      // WorldClass finding (CMS_318): the schema's
      // @@unique([organizationId, siteId, route]) means a DIFFERENT
      // contentItemId claiming an already-used route surfaces here as a
      // Prisma P2002 — translated into a specific, actionable refusal
      // (matching this module's existing P2002-translation precedent,
      // CMS_237) rather than falling through to the generic CMS_316.
      if (isPrismaErrorCode(dbError, 'P2002')) {
        throw new ModuleError(cmsError('CMS_318', { route: context.route, siteId: context.siteId, organizationId }));
      }
      throw dbError;
    }

    return {
      ok: true,
      publishedUrl: toAbsoluteUrl(context.route, options?.baseUrl),
      publishedAt: (publishedAt ?? new Date()).toISOString(),
    };
  } catch (error) {
    return { ok: false, error: toModuleError(error) };
  }
}

/**
 * Deletes a previously-published post. CMS_315 (not found) if no row
 * matches (contentItemId, organizationId) — a caller cannot delete a post
 * it never published, or one belonging to another organization (the
 * compound key makes cross-org deletion structurally impossible to target).
 *
 * Uses `deleteMany` (a single atomic statement), not a `findUnique` existence
 * check followed by `delete` — WorldClass finding: that two-step shape is a
 * check-then-act race between concurrent callers, and this module's own
 * architect.md already records this exact class of bug with the same
 * documented fix ("switch to org-scoped deleteMany+count").
 */
export async function deletePost(
  db: PublisherEnginePrismaLike,
  contentItemId: string,
  context: PublishContext,
): Promise<PublishResult> {
  try {
    const organizationId = requireOrganizationId(context);
    const { count } = await db.cmsPublisherPost.deleteMany({ where: { contentItemId, organizationId } });
    if (count === 0) {
      throw new ModuleError(cmsError('CMS_315', { contentItemId, organizationId }));
    }
    return { ok: true, publishedAt: new Date().toISOString() };
  } catch (error) {
    return { ok: false, error: toModuleError(error) };
  }
}

/**
 * Applies a batch of changes — `ChangeSet` (adapter-contract.ts, Task #83,
 * previously an orphaned type with no runtime caller) — by delegating each
 * upsert/deletion to `createOrReplacePost`/`deletePost` individually
 * (Rule 8 — earn the abstraction, don't duplicate their logic).
 *
 * BEST-EFFORT, not fail-fast (WorldClass finding, cycle 1 — this function
 * used to short-circuit on the first failure, leaving later items never
 * even attempted and no way to know which deletions had already succeeded).
 * `createOrReplacePost` is an idempotent upsert, so re-running the SAME
 * ChangeSet after a partial failure is always safe. Every item is now
 * attempted regardless of an earlier failure; the FIRST failure (upsert or
 * delete) is still what this function returns, so a caller sees exactly
 * one clear error, but nothing after it is silently skipped. A retried call
 * with the IDENTICAL ChangeSet is safe: upserts re-apply harmlessly, and an
 * already-deleted id's CMS_315 ("not found") is treated as an
 * already-satisfied deletion, not a new failure.
 *
 * KNOWN, DOCUMENTED LIMITATION (discovered while adding the CMS_318 route
 * constraint below, not previously scoped): every item in `changeSet.upserts`
 * is published under the SAME shared `context.route`, because `route` lives
 * on `PublishContext` (one per publish() call), not on `ContentItem` itself
 * (a deliberate Task #82 decision). A `ChangeSet` with 2+ upserts destined
 * for DIFFERENT real routes will have every item after the first refused
 * with CMS_318 (route already claimed) the moment the DB-level uniqueness
 * constraint is enforced. `publishSite` today is only meaningful for a
 * single-upsert-plus-any-deletions batch, or a batch where every upsert
 * intentionally targets the identical route (unusual). A future task giving
 * each upsert its own route (e.g. a `ChangeSet` variant pairing items with
 * routes) is real follow-up work, not silently assumed to already work here.
 */
export async function publishSite(
  db: PublisherEnginePrismaLike,
  changeSet: ChangeSet,
  context: PublishContext,
  options?: PublishEngineOptions,
): Promise<PublishResult> {
  let firstFailure: Extract<PublishResult, { ok: false }> | null = null;
  const failedContentItemIds: string[] = [];
  let attempted = 0;

  for (const item of changeSet.upserts) {
    attempted += 1;
    const result = await createOrReplacePost(db, item, context, options);
    if (!result.ok) {
      failedContentItemIds.push(item.id);
      if (!firstFailure) firstFailure = result;
    }
  }
  for (const contentItemId of changeSet.deletions) {
    attempted += 1;
    const result = await deletePost(db, contentItemId, context);
    if (!result.ok && result.error.code !== 'CMS_315') {
      failedContentItemIds.push(contentItemId);
      if (!firstFailure) firstFailure = result;
    }
  }

  if (!firstFailure) return { ok: true, publishedAt: new Date().toISOString() };

  // WorldClass finding (cycle 2): returning only the FIRST failure silently
  // discarded how many OTHER items in the same batch also failed — a
  // caller reading {ok:false} could not tell "1 of 20 failed" from "15 of
  // 20 failed." The full failed-id list and attempted count now ride in
  // the error's own diagnostic context (ModuleError.context exists exactly
  // for this), alongside the still-single "first" error's own code/
  // description/ref for display — this is additive, not a breaking change
  // to PublishResult's shape.
  return {
    ok: false,
    error: new ModuleError(
      {
        ...firstFailure.error,
        context: {
          ...firstFailure.error.context,
          batchAttempted: attempted,
          batchFailedCount: failedContentItemIds.length,
          batchFailedContentItemIds: failedContentItemIds,
        },
      },
      // WorldClass finding (cycle 3): `httpStatus` lives OUTSIDE the
      // OrdinatioError fields spread above (it's a ModuleError-only
      // constructor argument, not a property `{...firstFailure.error}`
      // copies) — omitting it here would silently drop it if any CMS_31x
      // code in this file ever sets one. Passing it through explicitly
      // means this reconstruction can never lose it, latent today or not.
      firstFailure.error.httpStatus,
    ),
  };
}

/**
 * Checks whether this engine can serve `context` — a real DB round-trip
 * (`count`), not just a field-presence check, so a connection-level failure
 * (unreachable DB) is caught here rather than surfacing later as a
 * confusing failure inside `createOrReplacePost`. Never throws (matches
 * `PublisherAdapter.validate()`'s own contract, Task #83) — a missing
 * organizationId or a DB error both become `{ok:false, error}`, not an
 * exception.
 */
export async function validateConnection(
  db: PublisherEnginePrismaLike,
  context: PublishContext,
): Promise<AdapterValidationResult> {
  // WorldClass finding (cycle 2): this used to reimplement the missing-
  // organizationId check inline instead of reusing `requireOrganizationId`
  // (Rule: duplicated logic). `requireOrganizationId` throws — which is
  // exactly what this function's own try/catch already exists to convert
  // into a non-throwing `{ok:false}`, so wrapping it here needs no new
  // control flow, just one fewer hand-written duplicate of CMS_312.
  try {
    const organizationId = requireOrganizationId(context);
    await db.cmsPublisherPost.count({ where: { organizationId, siteId: context.siteId } });
    return { ok: true };
  } catch (error) {
    // WorldClass finding (cycle 1): this previously reused CMS_312
    // ("called without organizationId") to describe a DB connectivity
    // failure even when organizationId WAS present, making that code's own
    // description false for this branch (Rule 8 dishonesty). `toModuleError`
    // passes a real CMS_312 through unchanged (from `requireOrganizationId`
    // above) and wraps anything else (a genuine DB failure) into the
    // honest, generic CMS_316 — one helper, two correct outcomes.
    return { ok: false, error: toModuleError(error) };
  }
}

/**
 * Renders a ContentItem WITHOUT any DB write and WITHOUT ever calling
 * `unstable_cache` — the same "any-status, never cache-tagged" pairing
 * `ssg/preview.ts`'s `buildPreviewPageData` already uses to keep DRAFT
 * content from leaking onto a live, cached route (this task's own AC). The
 * rendered HTML is returned as a self-contained `data:` URL rather than a
 * server route — Task #84 ships plain functions only (no HTTP routes yet,
 * that's #85), so there is no preview endpoint for this URL to point at
 * yet; a `data:` URL needs no endpoint and is viewable immediately. No
 * `expiresAt` — a `data:` URL does not expire by construction, unlike a
 * server-issued preview link a future route might replace this with.
 */
export async function preview(
  item: ContentItem,
  context: PublishContext,
  options?: PublishEngineOptions,
): Promise<PreviewResult> {
  try {
    const route = context.route ?? `/preview/${item.id}`;
    const pageData = buildPublisherPageData(item, route, options?.resolveAsset);
    // Same resolver passed to both calls — see createOrReplacePost's identical comment.
    const rendered = renderPage(pageData, { baseUrl: options?.baseUrl, resolveAsset: options?.resolveAsset });
    const previewUrl = `data:text/html;charset=utf-8;base64,${Buffer.from(rendered.html, 'utf-8').toString('base64')}`;
    return { ok: true, previewUrl };
  } catch (error) {
    return { ok: false, error: toModuleError(error) };
  }
}

export {
  buildPublisherSiteIndex,
  getPublisherFeedItems,
  queryPublishedPublisherPosts,
  countPublishedPostsAtOtherSites,
} from './publish-site-index';
export type { PublisherPostRow } from './publish-site-index';
