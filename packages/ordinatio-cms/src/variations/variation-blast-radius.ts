import { asCmsStorage } from '../storage/as-storage';
// ===========================================
// SECTION VARIATIONS V2 — BLAST RADIUS (design rules 3, 4, 9)
// ===========================================
// "Swift Otter is used on Home, Wedding, About — 3 pages." Editing a variation
// is World A: it changes EVERY page live-linked to it. Before the tool applies
// (or the owner confirms) such an edit, it must state exactly what changes —
// which pages, how many. This is the query behind that statement, and the
// number the enforced-confirmation gate (CMS_262/263) checks the caller's
// acknowledgement against.
//
// A "page" is a distinct CmsView. A variation used in two slots on one page is
// ONE page in the blast radius (pageCount), but both slots are reported
// (slotCount + pages[]), because a confirmed delete has to inline BOTH.
// ===========================================
// DEPENDS ON: (injected Prisma client — org-scoped through the CmsViewSlot→CmsView relation)
// USED BY (real non-test callers):
//   - sections/[type]/[presetId] route GET — the blast-radius preflight the UI reads (route.ts:111)
//   - variation-edit-service.ts — the LOOK-edit gate (applyVariationLookEdit:135)
//     and the delete gate (deleteVariationFlow:191)
//   - sections/[type]/[presetId]/revert route — the revert preflight (revert/route.ts:99)
//   NOTE: variation-delete.ts does NOT call this — it computes its own inline set
//   inline, so it is deliberately absent from this list.
// ===========================================

/** One slot (on one page) that live-links to the variation. */
export interface BlastRadiusPage {
  viewId: string;
  route: string;
  title: string;
  slotName: string;
}

/** What a variation edit/delete would touch. `pageCount` = distinct views. */
export interface BlastRadius {
  presetId: string;
  /** Distinct CmsViews affected — the number the confirmation gate compares. */
  pageCount: number;
  /** Slots affected (≥ pageCount — a page can use the variation more than once). */
  slotCount: number;
  /** ONE ENTRY PER SLOT (so pages.length === slotCount, NOT pageCount) — a page
   *  that uses the variation in two slots appears twice, each with its own
   *  slotName. Consumers that want the distinct-page list for display must dedupe
   *  by viewId; pageCount is the deduped count. (Not pre-deduped here because the
   *  delete path needs every slot to inline.) */
  pages: BlastRadiusPage[];
}

/** The one Prisma delegate this query needs — org scope rides the view relation. */
interface BlastRadiusClient {
  cmsViewSlot: {
    findMany: (args: {
      where: { presetId: string; view: { organizationId: string } };
      select: { id: true; slotName: true; view: { select: { id: true; route: true; title: true } } };
    }) => Promise<Array<{ id: string; slotName: string; view: { id: string; route: string; title: string } }>>;
  };
}

/**
 * Count and list the pages a variation is live-linked to. Org-scoped through
 * the CmsViewSlot→CmsView relation: a cross-org presetId returns an empty blast
 * radius (pageCount 0), exactly like an unused variation — usage of one org's
 * variations never leaks to another. Supported by CmsViewSlot_presetId_idx (#36).
 *
 * Throws raw on a DB failure — the ONLY caller sites are the variation
 * edit/delete routes and the blast-radius API, whose catch blocks wrap it with
 * their own CMS ref (CMS_232/CMS_233); a dedicated engine code here would be a
 * second ref for the same operation.
 */
export async function getVariationBlastRadius(
  db: unknown,
  organizationId: string,
  presetId: string,
): Promise<BlastRadius> {
  const prisma: BlastRadiusClient = asCmsStorage(db);

  const slots = await prisma.cmsViewSlot.findMany({
    where: { presetId, view: { organizationId } },
    select: { id: true, slotName: true, view: { select: { id: true, route: true, title: true } } },
  });

  const distinctViews = new Set<string>();
  const pages: BlastRadiusPage[] = [];
  for (const slot of slots) {
    distinctViews.add(slot.view.id);
    pages.push({
      viewId: slot.view.id,
      route: slot.view.route,
      title: slot.view.title,
      slotName: slot.slotName,
    });
  }

  return {
    presetId,
    pageCount: distinctViews.size,
    slotCount: slots.length,
    pages,
  };
}
