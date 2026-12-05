// ===========================================
// SITEWIDE GLOBAL SECTIONS ENGINE
// ===========================================
// Fetches CmsGlobalSection rows for one organization
// and merges them (navigation first, footer last)
// into a page's own slots. Shared by buildPageData
// (SSG) and buildPreviewPageData (preview) so no
// render path can skip the sitewide merge.
// ===========================================
// DEPENDS ON: @ordinatio/errors, ../errors (CMS_238)
// USED BY: ./builder.ts, ./preview.ts
// ===========================================

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../errors';
import { asCmsStorage } from '../storage/as-storage';

/**
 * One rendered page slot. Declared here — not in builder.ts — because this
 * engine both consumes slots (merge input) and produces them (injected
 * nav/footer); ./builder.ts composes PageData from PageSlot, so the import
 * arrow points one way and there is no module cycle.
 */
export interface PageSlot {
  /**
   * The real `CmsViewSlot.id` (Task #155, Batch 12) — undefined ONLY for the
   * two sitewide global sections (`toSlot()` below), which come from
   * `CmsGlobalSection`, a different table with no per-page row at all.
   *
   * CORRECTION (caught by independent review, not by this task's own build):
   * an earlier version of this comment claimed `slotName` carries no unique
   * constraint and could theoretically collide within a page — false.
   * `CmsViewSlot` genuinely has `@@unique([viewId, slotName])`
   * (schema.prisma:4021, confirmed directly, not re-guessed), and nothing
   * ever updates `slotName` after creation (confirmed — no PATCH route
   * touches it), so it is in fact a stable, DB-enforced unique key per page.
   * `id` is still the right choice, on a DIFFERENT, real basis: the
   * mutation APIs an edit-mode consumer actually calls
   * (`ReorderSchema`/`RemoveSlotSchema`, `apps/web/.../slots/schemas.ts`)
   * require the real `CmsViewSlot.id` directly — emitting it here means the
   * overlay's own contract already matches what the consuming API needs,
   * with no slotName→id translation step (and no DB round-trip to do that
   * translation) living anywhere in between.
   */
  id?: string;
  name: string;
  component: string;
  data: unknown;
  props: Record<string, unknown> | null;
  // Section Variations V2 (design rule 2). When a slot live-links to a
  // variation (stage #38), `look` carries that variation's current design and
  // `words` the slot's own per-page copy (CmsViewSlot.content); the renderer
  // merges them via resolveSlotRenderProps. Both undefined today — buildPageData
  // still maps `props` only, so every page renders byte-identically until #38
  // wires the presetId → variation lookup. `look` is the discriminator:
  // resolveSlotRenderProps merges only when `look` is present (a resolved
  // variation), so a slot carrying `words` but no `look` safely falls back to
  // `props` rather than rendering copy with the design dropped.
  look?: Record<string, unknown> | null;
  words?: Record<string, unknown> | null;
  sortOrder: number;
}

/**
 * The only slot names that may be defined sitewide. `navigation` always
 * renders before a page's own slots, `footer` always after — position is
 * fixed by the key, never by row order in the database.
 */
export const GLOBAL_SECTION_KEYS = ['navigation', 'footer'] as const;

/**
 * A sitewide section row (CmsGlobalSection) — edited once, merged into
 * every page at build time.
 */
export interface GlobalSectionRecord {
  key: string;
  component: string;
  props: Record<string, unknown> | null;
}

/**
 * Merge sitewide sections into a page's own slots. Pure — no DB access.
 *
 * - `navigation` is prepended, `footer` appended, regardless of row order.
 * - Only keys that have a row are injected.
 * - A per-view slot sharing a global key's name is dropped in favor of the
 *   global one (a stale per-page footer must not survive next to the
 *   sitewide footer).
 * - Rows with unknown keys are ignored.
 * - If two rows share a key, the LAST row wins (Map insertion order);
 *   fetchGlobalSections orders rows by updatedAt asc, so last-win =
 *   most-recently-edited-wins — the only defense until Task #2's migration
 *   adds a unique constraint on (key, organizationId).
 * - sortOrder is renumbered sequentially on EVERY path (merge or not) so
 *   consumers that sort see one numbering convention, never the caller's
 *   possibly-gappy input values.
 * - Every returned slot OBJECT is fresh on every path — reordering,
 *   renumbering, or reassigning fields on the result never writes back into
 *   the caller's slot objects. The copy is deliberately SHALLOW: `props` and
 *   `data` still reference the caller's values, so mutating nested content
 *   does reach the input. Callers treat slots as immutable render input; a
 *   deep clone would cost O(page content) per build for no consumer.
 */
export function mergeGlobalSections(
  slots: PageSlot[],
  globals: GlobalSectionRecord[]
): PageSlot[] {
  const known = new Map(
    globals
      .filter(g => (GLOBAL_SECTION_KEYS as readonly string[]).includes(g.key))
      .map(g => [g.key, g])
  );
  // Uniform contract even when there is nothing to merge: fresh objects AND
  // sequential renumbering on every path (see JSDoc) — `return slots;` here
  // would alias the input, and keeping gappy input numbering would give the
  // same function two output conventions depending on data.
  if (known.size === 0) return slots.map((s, i) => ({ ...s, sortOrder: i }));

  const own = slots.filter(s => !known.has(s.name));
  const toSlot = (g: GlobalSectionRecord): PageSlot => ({
    name: g.key,
    component: g.component,
    data: null,
    props: g.props,
    sortOrder: 0,
  });

  const navigation = known.get('navigation');
  const footer = known.get('footer');
  const merged = [
    ...(navigation ? [toSlot(navigation)] : []),
    ...own,
    ...(footer ? [toSlot(footer)] : []),
  ];
  return merged.map((s, i) => ({ ...s, sortOrder: i }));
}

/**
 * Augments a FLAT component-id list (not full PageSlot[]) with whatever live
 * global sections currently exist — the structural guard's own
 * (assertStructuralMatch) input shape, used at 2 real write-guard call sites
 * (the live editor's slots route, and the seed script's upsertWebsiteView).
 *
 * WHY THIS EXISTS, SEPARATELY FROM mergeGlobalSections (2026-10-14): once a
 * page's own per-page 'navigation'/'footer' CmsViewSlot row is removed in
 * favor of a real CmsGlobalSection row, that page's own `actualComponents`
 * (built from ITS OWN CmsViewSlot rows alone) would appear to be MISSING a
 * `required: true` template slot forever — assertStructuralMatchIfCurrently-
 * Conforms's own "skip if current doesn't already conform" escape hatch
 * would then silently and PERMANENTLY disable the whole structural guard for
 * every future edit to that page, not just fail once. This function closes
 * that gap by making "currently satisfies the template" reflect the real,
 * global-section-aware page the public site actually renders — the same
 * reality mergeGlobalSections already establishes for the RENDER path.
 *
 * DELIBERATE SIMPLIFICATION vs. mergeGlobalSections (disclosed, not hidden):
 * mergeGlobalSections drops a per-page slot by matching its `slotName`
 * against a global key; this function only has `component` strings to work
 * with (the structural guard's own input shape doesn't carry slot names), so
 * it drops by COMPONENT value instead. This is correct for every real
 * navigation/footer slot in this codebase today (slotName and component are
 * always identical for both — confirmed via direct DB query across all 32
 * pages before this function was written) but would be WRONG if a future
 * page ever reused the literal 'navigation'/'footer' component id for an
 * unrelated, non-global-section slot elsewhere in its own layout — a shape
 * that doesn't exist anywhere in the registry today.
 */
export function mergeGlobalSectionComponents(
  ownComponents: string[],
  globals: GlobalSectionRecord[],
): string[] {
  const navigation = globals.find((g) => g.key === 'navigation');
  const footer = globals.find((g) => g.key === 'footer');
  const superseded = new Set(
    [navigation?.component, footer?.component].filter((c): c is string => !!c),
  );
  const own = ownComponents.filter((c) => !superseded.has(c));
  return [
    ...(navigation ? [navigation.component] : []),
    ...own,
    ...(footer ? [footer.component] : []),
  ];
}

/** The one Prisma delegate this engine touches — optional on purpose (see fetchGlobalSections). */
interface GlobalSectionClient {
  cmsGlobalSection?: {
    findMany: (args: { where?: Record<string, unknown>; orderBy?: Record<string, unknown> }) => Promise<Record<string, unknown>[]>;
  };
}

// One warning per Prisma CLIENT (WeakSet), not a module-level boolean:
// production has one real client so it still warns once per process, but
// every test constructs a fresh mock client, so the warn-once assertion is
// deterministic under any test order and any vitest isolation setting
// (a module boolean here would be poisoned by whichever test ran first).
const warnedNoDelegateClients = new WeakSet<object>();

/**
 * Load sitewide sections for one organization.
 *
 * organizationId is REQUIRED and must equal the org scope the page's views
 * were loaded under. Live CmsView rows carry their owning org's real id;
 * '' is only the schema default kept for legacy/pre-tenant rows and for
 * extraction consumers running without multi-tenancy, who pass it
 * explicitly — it is NOT "the main site". A wrong scope here is a silently
 * missing sitewide nav/footer, which is why there is no default.
 *
 * The CmsGlobalSection model ships in cms Task #2 (.autocode/debt.md CMS-1).
 * A Prisma client generated before that migration has no cmsGlobalSection
 * delegate — that is "sitewide sections not provisioned yet", not a fault,
 * so we return [] AND warn once per client with a greppable marker so the
 * missing migration can never hide silently (the CMS-1 failure mode). This
 * guard is permanent: the package is extraction-ready (Rule 6) and a
 * consuming app may legitimately not have the model.
 *
 * A delegate that EXISTS but whose query fails IS a fault and throws
 * ModuleError CMS_238 — never silently render a page without its footer.
 */
export async function fetchGlobalSections(
  db: unknown,
  organizationId: string
): Promise<GlobalSectionRecord[]> {
  const prisma: GlobalSectionClient = asCmsStorage(db);
  if (typeof prisma.cmsGlobalSection?.findMany !== 'function') {
    if (!warnedNoDelegateClients.has(prisma)) {
      warnedNoDelegateClients.add(prisma);
      // Deliberately this package's only console call: the renderer signals
      // degradation with HTML comments, but this runs at the data layer
      // where no markup exists yet. Server-side only (Next server / SSG
      // build); the bracketed marker is stable and greppable.
      console.warn(
        '[@ordinatio/cms] CmsGlobalSection model not found in the Prisma client — ' +
          'sitewide navigation/footer skipped. Run the CmsGlobalSection migration.'
      );
    }
    return [];
  }
  try {
    const rows = await prisma.cmsGlobalSection.findMany({
      where: { organizationId },
      // mergeGlobalSections keeps the LAST row per key (Map insertion
      // order). Without an orderBy that means "whatever physical row order
      // the DB returns" — nondeterministic. Ordering by updatedAt asc makes
      // last-win mean most-recently-edited-wins. Removable only after Task
      // #2's unique on (key, organizationId) makes duplicates impossible.
      orderBy: { updatedAt: 'asc' },
    });
    return rows.map(row => ({
      key: row.key as string,
      component: row.component as string,
      props: row.props as Record<string, unknown> | null,
    }));
  } catch (error) {
    throw new ModuleError(
      cmsError('CMS_238', {
        organizationId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
  }
}
