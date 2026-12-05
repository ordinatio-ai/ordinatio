// ===========================================
// SECTION VARIATIONS V2 — INLINE-AND-DELETE (design rule 4; #36 debt CMS-VAR-1)
// ===========================================
// #36 left CmsViewSlot.presetId a plain String with NO FK/onDelete so the APP
// owns what happens to live slots when their variation is deleted. The design-
// consistent choice (documented here + in the completion): a variation in use
// is REFUSED without blast-radius confirmation (CMS_263, symmetric with the
// edit gate); a CONFIRMED delete does NOT silently orphan those slots — it
// INLINES the variation's current look into each referencing slot first.
//
// The blast-radius gate is enforced HERE, in-transaction (not only at the route,
// symmetric with createPresetVersion): the DISTINCT live-linked page count is
// re-read inside the transaction and the delete is refused (CMS_263) unless the
// caller's acknowledgedBlastRadius matches it — TOCTOU-safe and co-located with
// the destructive mutation, so no future caller can skip it.
//
// Inlining = for each slot pointing at the variation, write the merged
// look⊕words (mergeLookWords, the #37 contract) into slot.props and clear
// presetId. The slot reverts to the flat-props render path (resolveSlotRenderProps
// keys off `look`; with no live-link it falls back to props) and renders
// identically to before the delete. Only then is the preset removed
// (CmsSectionPresetVersion cascades).
//
// ORPHAN-RACE HONESTY: presetId is FK-less (a #36 decision), so a concurrent
// views-PATCH link write is not blocked by the DB, and under READ COMMITTED the
// snapshot findMany cannot see a slot that live-links mid-transaction. The delete
// does a BOUNDED re-read-and-inline loop (below) so a slot that commits its link
// before any re-read is caught and inlined — the window shrinks to the final
// read→delete gap. A racer in that last gap is NOT hard-guaranteed against; it
// degrades gracefully (resolveVariationLooks resolves its dangling presetId to no
// look → the slot renders from its own props AND its per-page words: a legacy
// slot shows its props, and an assemble-born slot — props null, content in
// CmsViewSlot.content — shows those content words instead of a BLANK section
// (#53a fix in resolveSlotRenderProps/builder). Never crashing or leaking, and
// re-linkable). A true zero-window guarantee would need Serializable isolation on
// BOTH this delete AND the views link-write (write-skew) — tracked as a hardening
// follow-up; this is the honest contract, not a "never orphaned" claim.
// ===========================================
// DEPENDS ON: ../errors (cmsError, hasCmsRef), ../templates/look-words (mergeLookWords),
//   ../types (CmsMutationCallbacks)
// USED BY: sections/[type]/[presetId] route DELETE (confirmed delete)
// ===========================================

import { cmsError, hasCmsRef } from '../errors';
import { mergeLookWords } from '../templates/look-words';
import type { CmsMutationCallbacks } from '../types';
import { asCmsStorage } from '../storage/as-storage';

/** Prisma error code, if any — duck-typed (the engine takes an injected client
 *  and must not import @prisma/client). */
function prismaErrorCode(error: unknown): string | undefined {
  return (error as { code?: string } | null)?.code;
}

/** Bounded re-read passes to inline slots that live-link mid-delete (phantom
 *  reads under READ COMMITTED). 3 covers realistic contention; the residual
 *  final-gap racer heals via resolveVariationLooks (see header). */
const INLINE_REVERIFY_PASSES = 3;

interface DeleteModelClient {
  cmsSectionPreset: {
    findFirst: (args: { where: { id: string; organizationId: string }; select: { id: true; currentVersionId: true } }) => Promise<{ id: string; currentVersionId: string | null } | null>;
    delete: (args: { where: { id: string } }) => Promise<Record<string, unknown>>;
  };
  cmsSectionPresetVersion: {
    findFirst: (args: { where: { id: string; presetId: string }; select: { props: true } }) => Promise<{ props: unknown } | null>;
  };
  cmsViewSlot: {
    findMany: (args: { where: { presetId: string; view: { organizationId: string } }; select: { id: true; viewId: true; component: true; content: true } }) => Promise<Array<{ id: string; viewId: string; component: string; content: unknown }>>;
    update: (args: { where: { id: string }; data: { props: Record<string, unknown>; presetId: null } }) => Promise<Record<string, unknown>>;
  };
}

interface DeletePrismaLike extends DeleteModelClient {
  $transaction: <T>(fn: (tx: DeleteModelClient) => Promise<T>) => Promise<T>;
}

export interface InlineAndDeleteResult {
  deletedPresetId: string;
  /** Slots that were inlined + unlinked before the variation was removed. */
  inlinedSlotCount: number;
}

/**
 * Inline a variation's current look into every slot that live-links to it, then
 * delete the variation — atomically. INLINING ALWAYS RUNS: every referencing slot
 * keeps its look (baked into props) regardless of the flag, so a delete never
 * orphans a slot and loses the version-held look. Only the blast-radius
 * CONFIRMATION gate is optional: when enforceBlastRadius is true, a variation
 * still live-linked to ≥1 page whose acknowledgedBlastRadius does not match the
 * in-tx page count is refused (CMS_263). The parent preset is resolved org-scoped
 * inside the transaction (CMS_265 on cross-org / concurrently-deleted).
 *
 * @param organizationId REQUIRED — the org scope; slots are matched through the
 *   CmsViewSlot→CmsView org relation so no cross-org slot is ever touched.
 * @param enforceBlastRadius Whether to require the confirmation (default TRUE).
 *   As of #61 the caller (variation-edit-service.ts) always passes true — the
 *   confirmation gate is FLAG-INDEPENDENT (mirrors the #52 master lock): a
 *   variation with ≥1 real live-link is refused regardless of the org's
 *   CMS_SECTION_VARIATIONS state. Inlining itself (below) already ran
 *   unconditionally before #61 and still does — it inlines any slot that
 *   live-linked while the flag was on (the DELETE-side symmetry of the
 *   flag-transition-drift fix), so toggling the flag off can never turn a delete
 *   into silent data loss OR a silent unconfirmed fan-out.
 */
export async function inlineAndDeleteVariation(
  db: unknown,
  organizationId: string,
  presetId: string,
  acknowledgedBlastRadius?: number,
  callbacks?: CmsMutationCallbacks,
  enforceBlastRadius: boolean = true,
): Promise<InlineAndDeleteResult> {
  const prisma: DeletePrismaLike = asCmsStorage(db);

  let inlinedSlotCount: number;
  try {
    inlinedSlotCount = await prisma.$transaction(async (tx) => {
      const preset = await tx.cmsSectionPreset.findFirst({
        where: { id: presetId, organizationId },
        select: { id: true, currentVersionId: true },
      });
      if (!preset) {
        const err = cmsError('CMS_265', { presetId, organizationId });
        throw new Error(`[${err.ref}] ${err.description}`);
      }

      const slots = await tx.cmsViewSlot.findMany({
        where: { presetId, view: { organizationId } },
        select: { id: true, viewId: true, component: true, content: true },
      });

      // Blast-radius CONFIRMATION gate (defense-in-depth, TOCTOU-safe), symmetric
      // with the edit: refuse a delete of a still-in-use variation whose
      // acknowledgement doesn't match the DISTINCT page count seen inside this
      // transaction. Gated by enforceBlastRadius (off-flag skips the confirmation
      // but still inlines below — the delete never loses a look).
      const pageCount = new Set(slots.map((s) => s.viewId)).size;
      if (enforceBlastRadius && pageCount >= 1 && acknowledgedBlastRadius !== pageCount) {
        const err = cmsError('CMS_263', { presetId, organizationId, pageCount });
        throw new Error(`[${err.ref}] ${err.description}`);
      }

      // The variation's current LOOK — what each live slot renders right now.
      // After #37's backfill every preset has a currentVersion, and the POST that
      // creates a variation sets one in-tx, so a live-linked slot ALWAYS has a
      // non-empty look here. The `{}` fallback below is not a render-preservation
      // guarantee for a hypothetical currentVersionId-null preset (such a preset
      // never resolves in resolveVariationLooks, so its slots were rendering from
      // their own props, not from content) — it exists only so an unreachable
      // state degrades to words-only rather than throwing.
      let look: Record<string, unknown> = {};
      if (preset.currentVersionId) {
        const current = await tx.cmsSectionPresetVersion.findFirst({
          where: { id: preset.currentVersionId, presetId },
          select: { props: true },
        });
        if (current?.props && typeof current.props === 'object') {
          look = current.props as Record<string, unknown>;
        }
      }

      // Inline every referencing slot (bake look⊕words into props, drop the
      // live-link), THEN re-read and inline any that live-linked since the
      // snapshot and inline those too — bounded passes. presetId is FK-less (a
      // #36 decision), so the DB won't block a concurrent views-PATCH link write;
      // under READ COMMITTED the first findMany can't see a slot that commits
      // mid-transaction, so a single pass could orphan it. The re-read loop
      // catches such a phantom and inlines it, shrinking the window to the final
      // read→delete gap. That last-gap racer is NOT hard-guaranteed against — it
      // degrades gracefully: resolveVariationLooks resolves a dangling presetId
      // to no look and the slot renders from its own props AND its per-page words
      // — a legacy slot shows its props, an assemble-born slot (props null,
      // content in CmsViewSlot.content) shows those content words rather than a
      // BLANK section (#53a). Never a crash, never a cross-org leak, re-linkable.
      // Honest contract: referencing slots at delete time are inlined; a
      // final-window racer heals, it does not orphan-crash or blank.
      // NB: the re-read only sees a mid-tx phantom link under READ COMMITTED
      // (Postgres' + Prisma's default). A stricter isolation level (REPEATABLE
      // READ/Serializable) would snapshot the first findMany and the re-reads
      // could never observe the phantom — silently reverting this loop to
      // single-pass. If this tx is ever run at a stricter level, revisit (a true
      // zero-window guarantee wants Serializable on BOTH txns anyway — see header).
      const inlinedIds = new Set<string>();
      let pending = slots;
      for (let pass = 0; pass < INLINE_REVERIFY_PASSES; pass++) {
        const fresh = pending.filter((s) => !inlinedIds.has(s.id));
        if (fresh.length === 0) break;
        for (const slot of fresh) {
          const words = (slot.content && typeof slot.content === 'object')
            ? (slot.content as Record<string, unknown>)
            : {};
          await tx.cmsViewSlot.update({
            where: { id: slot.id },
            data: { props: mergeLookWords(slot.component, look, words), presetId: null },
          });
          inlinedIds.add(slot.id);
        }
        // Re-read before the NEXT pass to catch a phantom link write. Skip it on
        // the final pass — the loop is about to exit and the result would be
        // discarded (one wasted in-tx query otherwise). The unguarded final-window
        // racer after the last read heals gracefully (see header).
        if (pass < INLINE_REVERIFY_PASSES - 1) {
          pending = await tx.cmsViewSlot.findMany({
            where: { presetId, view: { organizationId } },
            select: { id: true, viewId: true, component: true, content: true },
          });
        }
      }

      await tx.cmsSectionPreset.delete({ where: { id: presetId } });
      return inlinedIds.size;
    });
  } catch (error) {
    if (hasCmsRef(error, 'CMS_265') || hasCmsRef(error, 'CMS_263')) throw error;
    // A row deleted between the in-tx findFirst and the delete/inline surfaces as
    // P2025 — a not-found race, not infra: CMS_265 (→404), symmetric with the
    // pre-read cross-org/not-found check and with createPresetVersion.
    if (prismaErrorCode(error) === 'P2025') {
      const nf = cmsError('CMS_265', { presetId, organizationId });
      throw new Error(`[${nf.ref}] ${nf.description}`);
    }
    const err = cmsError('CMS_264', { presetId, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Isolated post-commit callback (symmetric with createPresetVersion): the
  // variation is already deleted + slots inlined. emitEvent is a must-not-throw
  // contract (the host's sink self-catches); this catch is the defense-in-depth
  // backstop so a consumer emitEvent failure can NOT propagate as a write failure
  // (which the route would report 500, risking a confusing re-delete). NOT a bare
  // catch — a WRITE error threw inside the tx above with a ref; this is a committed
  // side-effect and the logger-less engine leaves logging to the sink. Bind, don't rethrow.
  try {
    await callbacks?.emitEvent?.('cms.variation_deleted', { presetId, inlinedSlotCount });
  } catch (callbackError) {
    void callbackError;
  }

  return { deletedPresetId: presetId, inlinedSlotCount };
}
