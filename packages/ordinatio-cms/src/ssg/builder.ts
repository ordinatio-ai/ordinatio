// ===========================================
// CMS STATIC SITE BUILDER
// ===========================================
// Resolves CMS views into fully hydrated page
// data objects. The consuming app (Next.js ISR,
// static export, etc.) renders these into HTML.
// Sitewide nav/footer merging lives in
// ./global-sections.ts; the preview twin of
// buildPageData lives in ./preview.ts; per-slot
// dataSource resolution (artifact/artifact_list/
// schema_type/static) lives in ./resolve-data-source
// (split out, Task #79/W18C, Rule 1). staticConfigToData
// lives in ./static-config (its own leaf module, split out
// to break a builder.ts ↔ resolve-data-source.ts cycle) and
// is re-exported here so ./preview.ts's existing import path
// keeps resolving unchanged.
// ===========================================
// DEPENDS ON: ./global-sections, ./resolve-data-source, ./static-config
// USED BY: ./preview.ts, index.ts (public API)
// ===========================================

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../errors';
import {
  fetchGlobalSections,
  mergeGlobalSections,
  type PageSlot,
} from './global-sections';
import { resolveVariationLooks } from './variation-links';
import { mergeLookWords } from '../templates/look-words';
import { resolveDataSource } from './resolve-data-source';
import { asCmsStorage } from '../storage/as-storage';

interface PrismaLike {
  cmsView: {
    // Exactly the compound key — CmsView is @@unique([route, organizationId]),
    // so a bare-route lookup is not just wrong at runtime: reverting the
    // where-clause to { route } is a compile error here.
    findUnique: (args: { where: { route_organizationId: { route: string; organizationId: string } }; include?: Record<string, unknown> }) => Promise<Record<string, unknown> | null>;
    // buildSiteIndex's query — same pin: an org's site index must never
    // list another org's routes, so the shape is compile-enforced too.
    // isLocked: false is compile-pinned alongside status/organizationId —
    // the master showcase (isLocked: true, seeded status: 'VERIFIED') would
    // otherwise appear in the public sitemap/site index despite getPageHtml
    // (apps/web/src/lib/cms-public-render.ts) already refusing to ever
    // render it: a sitemap <loc> entry that 404s is a real, silent defect
    // (Task #68). This package cannot import apps/web's isMasterView/
    // MASTER_VIEW_ROUTE (Rule 3: layers down only, no upward import), so the
    // equivalent DB-column half of that predicate is re-derived here
    // directly — isLocked is a plain, non-nullable @default(false) column,
    // not an apps/web concept, so no layering violation.
    findMany: (args: { where: { status: 'VERIFIED'; organizationId: string; isLocked: false }; orderBy?: Record<string, unknown> }) => Promise<Record<string, unknown>[]>;
  };
}

/**
 * Resolved page data — everything needed to render a page.
 */
export interface PageData {
  route: string;
  title: string;
  description: string | null;
  template: string;
  metadata: Record<string, unknown> | null;
  slots: PageSlot[];
  publishedAt: string | null;
  builtAt: string;
  // Raw, unsanitized CmsView.customCss (2026-09-27 page-level design escape
  // hatch) — sanitized at the actual injection point (renderer.ts's
  // renderPage, via sanitizePageCustomCss), never here. null/absent means
  // no override, byte-identical to every page built before this field
  // existed.
  customCss: string | null;
}

/**
 * Site index — all published routes.
 */
export interface SiteIndex {
  routes: Array<{
    route: string;
    title: string;
    template: string;
    publishedAt: string | null;
  }>;
  totalPages: number;
  builtAt: string;
}

export { staticConfigToData } from './static-config';

/**
 * The view fields both builders assemble from. Kept as a plain shape so
 * buildPageData (untyped Prisma row, casts at the call site) and
 * buildPreviewPageData (typed PreviewView) share ONE assembly path.
 */
export interface PageViewFields {
  route: string;
  title: string;
  description: string | null;
  template: string;
  metadata: Record<string, unknown> | null;
  publishedAt: Date | null;
  customCss: string | null;
}

/**
 * Final PageData assembly — shared by buildPageData (SSG) and
 * buildPreviewPageData (preview) so publishedAt/builtAt normalization and
 * the output shape can never diverge between the two render paths.
 */
export function assemblePageData(
  view: PageViewFields,
  slots: PageSlot[]
): PageData {
  return {
    route: view.route,
    title: view.title,
    description: view.description,
    template: view.template,
    metadata: view.metadata,
    slots,
    publishedAt: view.publishedAt ? view.publishedAt.toISOString() : null,
    builtAt: new Date().toISOString(),
    customCss: view.customCss,
  };
}

/**
 * Build page data for a single route.
 * Resolves all view slots, fetches their data sources, and merges the
 * organization's sitewide navigation/footer.
 *
 * @param organizationId — REQUIRED. The org scope the views were created
 *   under; '' is only the schema default for legacy/pre-tenant rows and for
 *   extraction consumers without multi-tenancy, so a defaulted '' would
 *   silently build zero live pages. Used for BOTH the compound-key view
 *   lookup and the global-section fetch, so one org's pages can never pick
 *   up another org's footer.
 */
export async function buildPageData(
  db: unknown,
  route: string,
  organizationId: string
): Promise<PageData | null> {
  const prisma: PrismaLike = asCmsStorage(db);

  try {
    // CmsView.@@unique([route, organizationId]) — must use compound key.
    const view = await prisma.cmsView.findUnique({
      where: { route_organizationId: { route, organizationId } },
      include: {
        slots: {
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    if (!view || view.status !== 'VERIFIED') return null;

    const rawSlots = (view.slots as Array<Record<string, unknown>>) ?? [];
    // Section Variations V2 (World A): resolve every live-linked slot's variation
    // to its CURRENT look in one batch (no N+1), org-scoped. A slot with a
    // presetId renders that variation's look ⊕ its own words; a slot without one
    // renders from props exactly as before (#37 fallback — resolveSlotRenderProps
    // keys off `look`). An unresolvable presetId (deleted/cross-org) also falls
    // back to props, so a page never blanks.
    const variationLooks = await resolveVariationLooks(
      prisma,
      organizationId,
      rawSlots.map((slot) => slot.presetId as string | null),
    );

    const slots = await Promise.all(
      rawSlots.map(async (slot) => {
        const dataSource = slot.dataSource as { type: string; config: Record<string, unknown> } | null;
        let data: unknown = null;

        if (dataSource) {
          data = await resolveDataSource(db, dataSource, organizationId);
        }

        const presetId = slot.presetId as string | null;
        const isLiveLink = presetId != null;
        const look = presetId ? variationLooks.get(presetId) : undefined;
        const words = (slot.content as Record<string, unknown> | null) ?? {};
        // `data` fallback (Rule 11 WYSIWYG parity + #53a dangling-link safety):
        //  - resolved live-link → the merged look⊕words (matches buildPreviewPageData);
        //  - DANGLING live-link (presetId set but no look — deleted/cross-org/
        //    version-read miss) → the per-page `words`, so a ctx.data-only section
        //    renders the page's content instead of BLANK (the words survive in
        //    CmsViewSlot.content; only the shared LOOK is lost until the link heals);
        //  - non-live-linked slot → null (renders from props, unchanged).
        // A real dataSource always wins (data already set above).
        const dataForSlot = data ?? (look ? mergeLookWords(slot.component as string, look, words) : (isLiveLink ? words : null));

        return {
          id: slot.id as string,
          name: slot.slotName as string,
          component: slot.component as string,
          data: dataForSlot,
          props: slot.props as Record<string, unknown> | null,
          // A resolved live-link sets look+words (renderer merges them). A DANGLING
          // live-link still passes `words` (no look) so resolveSlotRenderProps
          // renders the page's words rather than {} (#53a). A non-live slot passes
          // neither, keeping the pure-props path.
          ...(look ? { look, words } : (isLiveLink ? { words } : {})),
          sortOrder: slot.sortOrder as number,
        };
      })
    );

    const globals = await fetchGlobalSections(db, organizationId);

    return assemblePageData(
      {
        route: view.route as string,
        title: view.title as string,
        description: view.description as string | null,
        template: view.template as string,
        metadata: view.metadata as Record<string, unknown> | null,
        publishedAt: view.publishedAt as Date | null,
        customCss: view.customCss as string | null,
      },
      mergeGlobalSections(slots, globals)
    );
  } catch (error) {
    // Already-diagnosed errors (fetchGlobalSections' CMS_238 ModuleError)
    // pass through with their ref intact; raw infra failures get CMS_239
    // instead of escaping the package refless (Rule 8).
    if (error instanceof ModuleError) throw error;
    const err = cmsError('CMS_239', { route, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Build a site index of all published views — the data source for
 * sitemap.xml (Task #68). Excludes locked views (isLocked: true, which
 * includes the '/_guide' master showcase) even when VERIFIED: a locked view
 * is never publicly renderable (see getPageHtml's own MASTER_VIEW_ROUTE
 * guard), so listing one here would put a 404-on-click URL straight into
 * search-engine crawl data.
 *
 * @param organizationId — REQUIRED (same contract as buildPageData: live
 *   rows carry real org ids; '' is legacy/pre-tenant only). An org's site
 *   index must never list another org's routes, so the status filter alone
 *   is not enough — the query is always org-scoped.
 */
export async function buildSiteIndex(
  db: unknown,
  organizationId: string
): Promise<SiteIndex> {
  const prisma: PrismaLike = asCmsStorage(db);

  try {
    const views = await prisma.cmsView.findMany({
      where: { status: 'VERIFIED', organizationId, isLocked: false },
      orderBy: { route: 'asc' },
    });

    return {
      routes: views.map(v => ({
        route: v.route as string,
        title: v.title as string,
        template: v.template as string,
        publishedAt: v.publishedAt ? (v.publishedAt as Date).toISOString() : null,
      })),
      totalPages: views.length,
      builtAt: new Date().toISOString(),
    };
  } catch (error) {
    const err = cmsError('CMS_239', { organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
