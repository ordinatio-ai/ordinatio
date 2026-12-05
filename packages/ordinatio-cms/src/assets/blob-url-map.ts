import { asCmsStorage } from '../storage/as-storage';
// ===========================================
// ASSET URL RESOLUTION — public-render pre-resolution
// ===========================================
// resolveAsset (the renderer's per-slot callback, RenderPageOptions) is
// synchronous with no DB access — it cannot look up an asset's storageUrl
// itself. This module lets a caller (the public render path) pre-resolve
// every asset ID actually referenced on a page into a Map BEFORE calling
// renderPage, so resolveAsset becomes a pure Map lookup at render time.
//
// Storage-agnostic by design (matches asset-mutations.ts's own header
// comment): this file only reads whatever storageUrl already holds — a
// Vercel Blob URL, a data: URL, or an external URL. It has no Blob SDK
// dependency and never will; the app layer decides what storageUrl means.
// ===========================================
// DEPENDS ON: nothing (pure DB read + a generic object walk)
// USED BY: apps/web/src/lib/cms-public-render.ts
// ===========================================

interface PrismaLike {
  cmsAsset: {
    findMany: (args: {
      where: { id: { in: string[] }; organizationId: string; isPublic: true };
      select: { id: true; storageUrl: true };
    }) => Promise<Array<{ id: string; storageUrl: string }>>;
  };
}

/**
 * Resolve a batch of asset ids to their current storageUrl in ONE query
 * (never N+1 — a page can reference dozens of images across its slots).
 * An id with no matching row is simply absent from the returned Map (never
 * throws) — the caller's own fallback path decides what to do with a miss.
 *
 * SECURITY (WorldClass cycle 1, Architecture severity 8): both `organizationId`
 * and `isPublic: true` are REQUIRED in the query, compile-enforced by
 * PrismaLike's where shape — deleting either is a type error, not just a
 * runtime gap. Without them, ANY asset id referenced on ANY page (including
 * one belonging to a different tenant org, or explicitly non-public) would
 * resolve to its real storageUrl here — a cross-tenant leak WORSE than the
 * pre-existing CMS-17 gap (this codebase's asset-serve fallback route, per
 * CMS-17, at least checks isPublic; this map-hit path must check BOTH
 * isPublic AND organizationId to be no less safe than that fallback, and
 * strictly safer on the org axis).
 *
 * NOT URL-SHAPE VALIDATED, DELIBERATELY (Task #76): the returned Map can
 * hold a real Blob URL, an external URL, OR a raw not-yet-migrated
 * `data:image/...;base64,...` value — this function does not distinguish
 * them, by design. A `data:` value is perfectly valid for a section's own
 * `<img src>` (every section uses this same Map via `resolveAsset`), so
 * filtering it out here would silently break legitimate images. The ONE
 * consumer that cannot accept a `data:` URI is the Open Graph `og:image`
 * tag (crawlers require a fetchable http(s) URL) — that guard lives at the
 * actual point of OG-specific consumption, `toAbsoluteOgImage` in
 * `templates/renderer.ts`, not here. Do not "fix" a data: URI leak by
 * filtering it out of this Map; fix it at the OG-image call site instead.
 */
export async function buildAssetUrlMap(
  db: unknown,
  organizationId: string,
  assetIds: string[],
): Promise<Map<string, string>> {
  if (assetIds.length === 0) return new Map();
  const prisma: PrismaLike = asCmsStorage(db);
  const rows = await prisma.cmsAsset.findMany({
    where: { id: { in: assetIds }, organizationId, isPublic: true },
    select: { id: true, storageUrl: true },
  });
  return new Map(rows.map((row) => [row.id, row.storageUrl]));
}

/**
 * Recursively walks a page's already-assembled slot data/props, collecting
 * every string value held under a key matching /AssetId$/i — the naming
 * convention EVERY section renderer already follows (avatarAssetId,
 * bgAssetId, imageAssetId, logoAssetId, ... 17 distinct field names as of
 * this writing, see blob-url-map.test.ts's pin test for the exact set).
 *
 * Deliberately a generic key-pattern sweep, NOT a hardcoded field-name
 * allowlist: an allowlist would just be the same list hand-maintained and
 * guaranteed to drift the next time a section adds a field. The pin test
 * is what keeps this auditable — a NEW field matching the pattern makes
 * the pin test fail loudly, so it gets reviewed rather than silently
 * entering asset resolution.
 */
export function extractAssetIdsFromPageData(pageData: unknown): string[] {
  const found = new Set<string>();
  const ASSET_ID_KEY = /AssetId$/i;

  function walk(value: unknown): void {
    if (value === null || value === undefined) return;
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }
    if (typeof value !== 'object') return;
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (ASSET_ID_KEY.test(key) && typeof val === 'string' && val.length > 0) {
        found.add(val);
      } else if (val !== null && typeof val === 'object') {
        walk(val);
      }
    }
  }

  const slots = (pageData as { slots?: unknown[] } | null)?.slots;
  if (Array.isArray(slots)) {
    for (const slot of slots) {
      const s = slot as { data?: unknown; props?: unknown };
      walk(s?.data);
      walk(s?.props);
    }
  }

  return [...found];
}
