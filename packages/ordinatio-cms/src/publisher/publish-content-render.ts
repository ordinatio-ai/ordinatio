// ===========================================
// CMS PUBLISHER — ContentItem -> PageData rendering
// ===========================================
// Generalizes the article-render path that today only binds `CmsArtifact`
// into `article-detail`'s synthetic PageData (via CmsView's
// resolveDataSource 'artifact' branch, ssg/resolve-data-source.ts) to
// instead accept a `ContentItem` — WITHOUT touching that existing path or
// CmsView's own pipeline at all (Task #84's own scope boundary). Reuses
// `assemblePageData` (ssg/builder.ts), the SAME shared assembly helper
// buildPageData/buildPreviewPageData already use, so a ContentItem-derived
// page is assembled identically to a CmsView-derived one — only the input
// side (ContentItem, not a CmsView row) differs.
//
// KNOWN LIMITATION, documented not silently faked: `ContentBlock`'s
// `{type:'text', format:'markdown'}` variant is NOT converted to styled
// HTML here — markdown-to-HTML is a real dependency/parser decision out of
// this task's scope. A markdown text block is HTML-escaped and rendered as
// plain text (safe, honest, but unstyled) until a real markdown pipeline is
// built. See state.md's 2026-08-06 Task #84 entry.
// ===========================================
// DEPENDS ON: ./content-item (ContentItem/ContentBlock), ../ssg/builder
// (assemblePageData, PageData), ../ssg/global-sections (PageSlot), ../errors
// (cmsError), @ordinatio/errors (ModuleError), ../templates/image-utils
// (escapeHtml)
// USED BY: ./publish-engine.ts (createOrReplacePost, preview), ./publish-site-index.ts
// (renderContentBlocks, validateContentBlockUrls, defaultResolveAsset — feed rendering),
// apps/public-site/scripts/build.ts (contentItemFromPublisherPostRow, Task #101 — the
// static build's row->ContentItem conversion)
// ===========================================

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../errors';
import { escapeHtml } from '../templates/image-utils';
import { assemblePageData, type PageData } from '../ssg/builder';
import type { PageSlot } from '../ssg/global-sections';
import type { ContentItem, ContentBlock } from './content-item';

/**
 * A fixed, never-resolvable dummy origin used ONLY to detect whether a
 * candidate relative path secretly changes origin when a real browser
 * parses it — never itself embedded into any output.
 */
const ORIGIN_ESCAPE_PROBE = 'https://ordinatio-publisher-url-safety-check.invalid';

/**
 * True if resolving `trimmed` (already confirmed to start with a single
 * `/`) against `ORIGIN_ESCAPE_PROBE` stays on that exact origin — i.e. the
 * path cannot smuggle a different host past a naive `startsWith('/')`
 * check. WorldClass finding (confirmed via Node's WHATWG-compliant `URL`,
 * the same parsing algorithm real browsers use): a hand-rolled
 * `!startsWith('//')` check alone is NOT sufficient — the URL Standard
 * normalizes a LEADING BACKSLASH the same as a forward slash for special
 * schemes (http/https), so `/\evil.com` starts with a single `/`, passes
 * that check, yet a real browser resolves it to `https://evil.com/`. Using
 * the actual parser (not a regex re-derivation of its normalization rules)
 * closes this AND any other WHATWG normalization quirk this file's author
 * has not thought of, rather than playing whack-a-mole with individual
 * bypass strings.
 */
function isSafeRelativePath(trimmed: string): boolean {
  try {
    return new URL(trimmed, ORIGIN_ESCAPE_PROBE).origin === ORIGIN_ESCAPE_PROBE;
  } catch {
    return false;
  }
}

/**
 * True for http(s) URLs and site-relative paths that a real browser
 * resolves back to THIS site — the only shapes this renderer will ever
 * embed into HTML it builds. Rejects `javascript:`, `data:`, `vbscript:`,
 * `file:`, protocol-relative `//host/...` (ambiguous scheme, refused
 * rather than guessed), backslash-based origin-escape paths (see
 * `isSafeRelativePath`), and bare non-absolute non-relative strings.
 */
export function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return isSafeRelativePath(trimmed);
  return false;
}

/**
 * Validate every link/video ContentBlock's URL BEFORE any rendering happens
 * (Rule 3 — validate at boundaries). Throws CMS_314 on the first unsafe URL
 * found; never silently drops or sanitizes a block — a caller that submits
 * an unsafe URL gets a clear, actionable refusal, not a quietly-mangled
 * page.
 */
export function validateContentBlockUrls(blocks: ContentBlock[]): void {
  for (const block of blocks) {
    if (block.type === 'link' && !isSafeHttpUrl(block.url)) {
      throw new ModuleError(cmsError('CMS_314', { blockType: 'link', url: block.url }));
    }
    if (block.type === 'video' && !isSafeHttpUrl(block.url)) {
      throw new ModuleError(cmsError('CMS_314', { blockType: 'video', url: block.url }));
    }
  }
}

/** Extracts an 11-char YouTube video id from any common YouTube URL shape (watch?v=, youtu.be/, embed/). Returns null if the URL doesn't match — the caller falls back to a plain link rather than guessing. */
function extractYoutubeId(url: string): string | null {
  const match = /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(url);
  return match ? match[1] : null;
}

/** Renders one ContentBlock to an HTML fragment. `resolveAsset` mirrors the renderer's own callback shape (templates/types.ts's ImageOptions-taking signature, narrowed here to the single-argument case this file needs) so an already-resolved asset URL is baked into the block's HTML at build time — `article-detail`'s `bodyHtml` is dumped into the DOM as-is, with no second resolution pass. */
function renderContentBlock(block: ContentBlock, resolveAsset: (assetId: string) => string): string {
  switch (block.type) {
    case 'text': {
      // Markdown is intentionally NOT parsed — see file header. Both
      // formats render as escaped, paragraph-wrapped plain text today.
      const lines = block.text.split(/\n{2,}/).map(p => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`);
      return lines.join('\n');
    }
    case 'image': {
      const src = resolveAsset(block.assetId);
      const alt = escapeHtml(block.alt ?? '');
      const figcaption = block.caption ? `<figcaption>${escapeHtml(block.caption)}</figcaption>` : '';
      return `<figure><img src="${escapeHtml(src)}" alt="${alt}" loading="lazy">${figcaption}</figure>`;
    }
    case 'link': {
      const label = escapeHtml(block.label ?? block.url);
      return `<p><a href="${escapeHtml(block.url)}" rel="noopener noreferrer">${label}</a></p>`;
    }
    case 'video': {
      const youtubeId = block.provider === 'youtube' ? extractYoutubeId(block.url) : null;
      if (youtubeId) {
        return `<div class="ocms-publisher-video"><iframe src="https://www.youtube.com/embed/${youtubeId}" title="Embedded video" loading="lazy" allowfullscreen sandbox="allow-scripts allow-same-origin allow-presentation"></iframe></div>`;
      }
      // Unknown/non-YouTube provider, or a YouTube URL this regex couldn't
      // parse: a plain link, never an arbitrary iframe from an
      // unrecognized origin (Rule 3 — untrusted input never becomes an
      // embed source without a known-safe host pattern).
      return `<p><a href="${escapeHtml(block.url)}" rel="noopener noreferrer">Watch video</a></p>`;
    }
    default: {
      // WorldClass finding (CMS_317): TypeScript proves this switch
      // exhaustive over ContentBlock's 4 statically-known variants, but
      // `block` here came from opaque, never-runtime-validated JSON (a DB
      // row cast with `as ContentBlock[]`, or a future untyped API body) —
      // TypeScript's proof does not hold at runtime. Before this fix, an
      // unmatched block fell through with no return, and `.join()` silently
      // stringified `undefined` into live page HTML. `block as { type:
      // unknown }` is a deliberate boundary cast (Rule 6) to read the
      // actual runtime value for diagnosis — the ONLY place in this
      // function that distrusts its own static type, because it is the
      // ONLY place handling a value already proven NOT to match that type.
      const unknown = block as { type: unknown };
      throw new ModuleError(cmsError('CMS_317', { blockType: unknown.type }));
    }
  }
}

/** Converts an ordered ContentBlock[] into the single HTML string `article-detail` expects as `bodyHtml` (templates/sections/article.ts). Every block renders in order; an empty array produces an empty string (a draft with no content yet is a valid, blank-body render, not an error — matches ContentItem's own "empty content[] is structurally valid" contract). */
export function renderContentBlocks(blocks: ContentBlock[], resolveAsset: (assetId: string) => string): string {
  return blocks.map(block => renderContentBlock(block, resolveAsset)).join('\n\n');
}

/** WorldClass finding (cycle 2, code-quality): this was independently re-declared in publish-site-index.ts, acknowledged in a comment rather than shared. Exported so every publisher file uses the ONE default resolver. */
export const defaultResolveAsset = (assetId: string): string => `/assets/${assetId}`;

/**
 * The exact `CmsPublisherPost` scalar columns `contentItemFromPublisherPostRow`
 * reads. Deliberately a STRUCTURAL subset, not an import of
 * `publish-site-index.ts`'s own `PublisherPostRow` — that file already
 * imports FROM this one (`renderContentBlocks`, `validateContentBlockUrls`,
 * `defaultResolveAsset`); importing back would be a circular dependency.
 * `publish-site-index.ts`'s row type is a structural superset of this one
 * (it has every field below, plus more), so a row fetched there satisfies
 * this interface with no cast at any call site — TypeScript structural
 * typing, not a coincidence to maintain by hand.
 */
export interface PublisherPostRowForContentItem {
  contentItemId: string;
  status: 'DRAFT' | 'PUBLISHED';
  title: string | null;
  subtitle: string | null;
  publicationDate: Date;
  tags: string[];
  content: unknown;
  metadata: unknown;
}

/**
 * Converts one `CmsPublisherPost` row back into the `ContentItem` shape
 * `buildPublisherPageData` accepts (Task #101 — the row→`ContentItem`
 * conversion this package never needed until a real reader of stored
 * posts existed). `content`/`metadata` are read the SAME way the Web
 * Authoring UI's edit page already trusts them
 * (`apps/web/src/app/dashboard/publisher/[contentItemId]/page.tsx`,
 * Task #87): a bare `as` cast off opaque JSON, safe specifically because
 * `createOrReplacePost` already validated the shape via `ContentItemSchema`
 * before this row could ever exist.
 *
 * WorldClass Task #101 cycle-3 fix (Vibes finding): an earlier version of
 * this comment claimed this was "the ONE place" the trust reasoning is
 * written down — false. `toFeedItems` (publish-site-index.ts) casts the
 * SAME `row.content` field the same way, independently, and was not
 * refactored to reuse this function (their output shapes differ —
 * `ContentItem` vs `FeedItem` — so merging them isn't a clean extraction).
 * Two sites share this reasoning today; `toFeedItems` cross-references this
 * comment rather than re-deriving it, so there is exactly one EXPLANATION,
 * even though there are two casts.
 * `schemaVersion` is hardcoded to the literal `1`, not read off the row's
 * own `schemaVersion` column — `ContentItem.schemaVersion` is typed as the
 * literal `1` (see content-item.ts's versioning policy) and no `2` exists
 * anywhere in this codebase yet; reading a `number` column into a `1`-only
 * literal type would need its own cast and buys nothing today.
 */
export function contentItemFromPublisherPostRow(row: PublisherPostRowForContentItem): ContentItem {
  const metadata = row.metadata as { ogImageAssetId?: string; ogImageUrl?: string } | null;
  return {
    schemaVersion: 1,
    id: row.contentItemId,
    status: row.status === 'PUBLISHED' ? 'published' : 'draft',
    title: row.title ?? undefined,
    subtitle: row.subtitle ?? undefined,
    publicationDate: row.publicationDate.toISOString(),
    tags: row.tags,
    content: row.content as ContentBlock[],
    metadata: metadata ?? undefined,
  };
}

/**
 * Builds a synthetic PageData for a ContentItem, using the SAME
 * `assemblePageData` helper `buildPageData`/`buildPreviewPageData` already
 * share (ssg/builder.ts) — the reuse point this task's own scope boundary
 * requires. Produces exactly one slot, `component: 'article-detail'`
 * (templates/sections/article.ts), with the SAME data field names that
 * section already reads from a `CmsArtifact` row today (`title`,
 * `bodyHtml`, `publishedAt`, `authorName`, `featuredImageId`) — no change
 * to that section, no new section, no touch to CmsView's pipeline.
 *
 * `context.route` must already be validated non-empty by the caller
 * (createOrReplacePost's CMS_313 check) — this function trusts its
 * presence and does not re-check it, since `preview()`'s caller supplies
 * its own synthetic route instead of requiring one.
 */
export function buildPublisherPageData(
  item: ContentItem,
  route: string,
  resolveAsset: (assetId: string) => string = defaultResolveAsset,
): PageData {
  validateContentBlockUrls(item.content);

  // The FIRST image block doubles as article-detail's dedicated hero
  // (`featuredImageId`, resolved separately at render time — see
  // publish-engine.ts's comment on why the SAME resolveAsset must reach
  // both call sites). It is excluded from `bodyHtml` so it never renders
  // twice on one page; every OTHER image block still renders inline via
  // renderContentBlocks, in its original position.
  const featuredImageIndex = item.content.findIndex((b) => b.type === 'image');
  const bodyBlocks = featuredImageIndex === -1 ? item.content : item.content.filter((_, i) => i !== featuredImageIndex);
  const featuredImage = featuredImageIndex === -1 ? undefined : (item.content[featuredImageIndex] as Extract<ContentBlock, { type: 'image' }>);

  const slot: PageSlot = {
    name: 'main',
    component: 'article-detail',
    data: {
      title: item.title ?? '',
      bodyHtml: renderContentBlocks(bodyBlocks, resolveAsset),
      publishedAt: item.publicationDate,
      featuredImageId: featuredImage?.assetId,
    },
    props: null,
    sortOrder: 0,
  };

  return assemblePageData(
    {
      route,
      title: item.title ?? '',
      description: item.subtitle ?? null,
      template: 'default',
      metadata: {
        ogImageAssetId: item.metadata?.ogImageAssetId,
        ogImageUrl: item.metadata?.ogImageUrl,
      },
      publishedAt: item.status === 'published' ? new Date(item.publicationDate) : null,
      // A publisher content item is never CmsView-backed — the page-level
      // customCss escape hatch (2026-09-27) doesn't apply to this content
      // type at all, so there is no value to thread through here.
      customCss: null,
    },
    [slot],
  );
}
