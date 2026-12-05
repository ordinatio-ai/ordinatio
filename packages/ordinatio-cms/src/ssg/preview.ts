// ===========================================
// PREVIEW PAGE DATA BUILDER
// ===========================================
// Builds PageData for the preview route — any
// status (not just VERIFIED), with the SAME
// sitewide nav/footer merge, static-config rule,
// and output assembly as buildPageData next door.
// ===========================================
// DEPENDS ON: ./builder (static rule + assembly),
//   ./global-sections (fetch + merge)
// USED BY: apps/web GET /api/cms/preview/[id]
// ===========================================

import { assemblePageData, staticConfigToData, type PageData } from './builder';
import { fetchGlobalSections, mergeGlobalSections } from './global-sections';
import { resolveVariationLooks } from './variation-links';
import { mergeLookWords } from '../templates/look-words';

/**
 * The subset of a CmsView row (with included slots) that preview rendering
 * needs. JSON columns are `unknown` so a Prisma findFirst result assigns
 * structurally with NO cast. Includes `organizationId` because the sitewide
 * nav/footer fetch must use the SAME org scope the row was loaded under —
 * carrying it on the row makes a mismatched scope unrepresentable (there is
 * no separate scope argument to get wrong). Extraction consumers without
 * multi-tenancy supply '' (the schema default their rows carry). Still
 * excludes `id` — unused here, and every extra field widens the structural
 * requirement for no benefit.
 */
export interface PreviewView {
  route: string;
  title: string;
  description: string | null;
  template: string;
  metadata: unknown;
  publishedAt: Date | null;
  organizationId: string;
  // Raw, unsanitized CmsView.customCss (2026-09-27 page-level design escape
  // hatch) — sanitized at render time (renderer.ts), never here. Optional so
  // extraction consumers and any caller selecting a narrower row still
  // type-check; absent behaves identically to null (no override).
  customCss?: string | null;
  slots: Array<{
    // Task #155 (Batch 12) — the real CmsViewSlot.id. Needed not because
    // slotName is unsafe as a key (it genuinely has @@unique([viewId,
    // slotName]) — see global-sections.ts's PageSlot.id doc comment for the
    // corrected record), but because the mutation APIs an edit-mode
    // consumer calls require the real id directly; emitting it here avoids
    // a slotName→id translation step. Optional here (matching PageSlot.id's
    // own optionality) rather than required: this
    // package's own tsconfig excludes *.test.ts from `tsc --noEmit`
    // (confirmed directly), so declaring it required would be an
    // enforcement claim this file structurally can't back up against its
    // own pre-existing fixtures — every REAL caller (apps/web's preview
    // route, via a genuine Prisma `include: { slots: true }`) always has a
    // real id regardless of what this type declares.
    id?: string;
    slotName: string;
    component: string;
    dataSource: unknown;
    props: unknown;
    sortOrder: number;
    // Section Variations V2 (#38): a slot that live-links to a variation renders
    // that variation's CURRENT look in preview too — the editor must show what
    // the published page will (World A). Optional so extraction consumers and
    // any caller selecting a narrower row still type-check; when absent the slot
    // renders from props exactly as before. The preview route's findFirst uses
    // `include: { slots }`, so these arrive on the row at runtime. A THIRD state
    // — presetId set but unresolvable (deleted/cross-org/version-read miss) —
    // is also deliberately handled (#53a): the slot falls back to its `content`
    // (words) rather than going blank. See buildPreviewPageData's slot map.
    presetId?: string | null;
    content?: unknown;
  }>;
}

/**
 * Build page data for preview — any status, same merge + static-config +
 * assembly rules as the SSG builder.
 *
 * Two DELIBERATE preview-only divergences, both documented at the line:
 * 1. data-first fallback for non-live-linked slots (`data ?? props ?? {}`) —
 *    see the slot map below. (Live-linked slots, resolved or dangling, use
 *    the SAME merged/words fallback as buildPageData — #53a parity.)
 * 2. Non-static dataSources (artifact/artifact_list/schema_type) are NOT
 *    resolved. The original blocker (resolveDataSource was not org-scoped —
 *    debt CMS-7) was FIXED 2026-07-17: resolveDataSource now requires and
 *    applies organizationId on every branch. Preview still resolves only
 *    static sources because adopting live queries here is a deliberate
 *    product decision for the editor path (fast, DB-light previews whose
 *    slot content is exactly what the editor shows), not a security
 *    workaround anymore — adopting them is future work that would also
 *    need the null-props/empty-static edge guarded (see qa.md 2026-07-13).
 */
export async function buildPreviewPageData(
  db: unknown,
  view: PreviewView
): Promise<PageData> {
  // Section Variations V2 (World A): resolve every live-linked slot's variation
  // to its CURRENT look — the SAME batch resolver + org scope buildPageData uses
  // — so the editor preview shows exactly what the published page renders. A
  // slot without a presetId (or an unresolvable one) renders from props, as before.
  const variationLooks = await resolveVariationLooks(
    db,
    view.organizationId,
    view.slots.map(slot => slot.presetId ?? null),
  );

  const ownSlots = view.slots.map(slot => {
    const dataSource = slot.dataSource as { type: string; config: Record<string, unknown> } | null;
    const props = slot.props as Record<string, unknown> | null;
    // staticConfigToData: the empty page-creation-default config must fall
    // through to props (debt CMS-4) — the identical rule buildPageData uses.
    const data = dataSource?.type === 'static' ? staticConfigToData(dataSource.config) : null;
    const isLiveLink = slot.presetId != null;
    const look = slot.presetId ? variationLooks.get(slot.presetId) : undefined;
    // A live-linked slot's effective props are the merged look⊕words; feed them
    // to BOTH `data` (for the article-family sections that read ctx.data — the
    // reason this preview builder copies props→data at all) and look/words (for
    // resolveSlotRenderProps → ctx.props). Without this, the `data` fallback
    // below would hand ctx.data an empty {} (props is null on a live-linked
    // slot) and shadow the variation look.
    const words = (slot.content as Record<string, unknown> | null) ?? {};
    // The live-link's effective props, used as the ctx.data fallback ONLY when
    // the slot has no real dataSource — a genuine dataSource array must still win
    // (`data ?? merged` below), or a collection section (Array.isArray(ctx.data))
    // would render empty in preview while the published build shows it.
    // buildPageData shares this same rule (a real dataSource always wins on
    // `data`) though its OWN terminal fallback (no dataSource, not live-linked)
    // is `null`, not this file's `props ?? {}` — this is divergence #1 in this
    // function's JSDoc, and it is a REAL, DELIBERATE gap, not merely inert
    // boilerplate: `props ?? {}` only equals `{}` (matching builder.ts's `null`
    // for every reader — `Array.isArray(null) === Array.isArray({})`,
    // `(null ?? {}).x === ({}).x`) when `props` is null/empty. A slot with a
    // real, populated `props` object (no dataSource, no live-link — e.g. a
    // legacy `article-detail`/`article-list` slot whose content predates its
    // dataSource, since those two renderers read ctx.data WITHOUT a `?? ctx.props`
    // guard — article.ts:renderArticleDetail, article.ts:renderArticleList's
    // `articles` field) genuinely renders that props content in preview while
    // the published SSG build renders blank/default for the SAME slot. This is
    // the exact "historical preview contract" divergence #1 already calls out
    // by name — not new, not fixed by this task, and worth a maintainer's
    // attention if it's ever reported as a preview/live mismatch.
    // This precedence (dataSource beats a live-link's look⊕words on `data`) is
    // pinned by preview.test.ts's "a genuine dataSource still wins" case — a
    // slot with BOTH a resolved presetId and a real static dataSource is a real,
    // reachable combination (nothing in the schema forbids it), not just a
    // theoretical one.
    const merged = look ? mergeLookWords(slot.component, look, words) : undefined;
    return {
      id: slot.id,
      name: slot.slotName,
      component: slot.component,
      // `data` fallback (matches buildPageData's #53a dangling-link safety):
      //  - resolved live-link → the merged look⊕words;
      //  - DANGLING live-link (presetId set but no look — deleted/cross-org/
      //    version-read miss) → the per-page `words`, so a ctx.data-only
      //    section renders the page's content instead of BLANK;
      //  - non-live-linked slot → the historical preview contract: props
      //    copied into `data` for the few sections that read ctx.data only
      //    (the artifact-fed article family), falling back to {}. Rendered
      //    output is identical to the SSG path (data: null) for every
      //    static-source section — they all read `ctx.data ?? ctx.props`
      //    (e.g. sections/pricing.ts, sections/footer.ts). Unifying
      //    data-vs-props is a renderer-contract change outside Task #1.
      data: data ?? merged ?? (isLiveLink ? words : (props ?? {})),
      props,
      // A resolved live-link sets look+words (renderer merges them). A
      // DANGLING live-link still passes `words` (no look) so
      // resolveSlotRenderProps renders the page's words rather than {}
      // (#53a). A non-live slot passes neither, keeping the pure-props path
      // — byte-identical to before for non-live-linked slots.
      ...(look ? { look, words } : (isLiveLink ? { words } : {})),
      sortOrder: slot.sortOrder,
    };
  });
  const globals = await fetchGlobalSections(db, view.organizationId);
  return assemblePageData(
    {
      route: view.route,
      title: view.title,
      description: view.description,
      template: view.template,
      metadata: view.metadata as Record<string, unknown> | null,
      publishedAt: view.publishedAt,
      customCss: view.customCss ?? null,
    },
    mergeGlobalSections(ownSlots, globals)
  );
}
