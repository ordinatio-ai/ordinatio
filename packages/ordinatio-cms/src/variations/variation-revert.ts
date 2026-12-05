// ===========================================
// SECTION VARIATIONS V2 — REVERT (undo, design rule 5)
// ===========================================
// "Put Otter back the way it was." Reverting a variation to a previous version
// restores that version's LOOK — and because of World A (live-linking), it
// restores EVERYWHERE the variation is used, instantly and from ONE action.
//
// Revert = write the OLD look FORWARD as a NEW current version (mirrors
// artifacts/artifact-versions.ts rollbackToVersion — history is append-only,
// NEVER rewound: the target look becomes a fresh max(version)+1 row and
// currentVersionId repoints to it). So "undo" is itself undoable, and the
// version list is a complete audit trail.
//
// The heavy lifting — max(version)+1 read IN-TRANSACTION, bounded P2002 retry
// for the version-number race, currentVersionId repoint atomic with the version
// create, the blast-radius acknowledgement gate (CMS_262), and post-commit
// callback isolation — is REUSED from createPresetVersion (the reviewed #38
// engine). This module adds only what revert needs on top: resolving the target
// version (CMS_270 when it does not exist) and rebuilding the gallery-preview
// blob from the reverted look + the variation's current (non-versioned) words.
//
// WHY A REVERT IS BLAST-RADIUS-GATED: it changes every live-linked page at once,
// exactly like an edit — so it takes the SAME enforced confirmation (design rule
// 9). The route pre-checks for a friendly 409; the gate itself is re-enforced
// in-transaction by createPresetVersion (TOCTOU-safe), so the acknowledgement
// flags simply flow straight through.
// ===========================================
// DEPENDS ON: ../errors (cmsError), ../templates/look-words (split/merge),
//   ./variation-versions (createPresetVersion), ../types (CmsMutationCallbacks)
// USED BY: sections/[type]/[presetId]/revert route (POST)
// ===========================================

import { cmsError } from '../errors';
import { splitLookWords, mergeLookWords } from '../templates/look-words';
import { createPresetVersion } from './variation-versions';
import type { CmsMutationCallbacks } from '../types';
import { asCmsStorage } from '../storage/as-storage';

/** The minimal read surface revert needs before delegating the write. */
interface RevertModelClient {
  cmsSectionPreset: {
    findFirst: (args: { where: { id: string; organizationId: string } }) => Promise<Record<string, unknown> | null>;
  };
  cmsSectionPresetVersion: {
    findFirst: (args: { where: { presetId: string; version: number } }) => Promise<Record<string, unknown> | null>;
  };
}

export interface RevertPresetInput {
  /** The version number to restore. Its stored props (the LOOK) is written
   *  forward as a new current version. */
  targetVersion: number;
  /** The blast-radius the caller acknowledged (design rule 9). Flows to
   *  createPresetVersion's in-tx gate: a shared variation (≥1 live-linked page)
   *  is refused (CMS_262) unless this equals the in-tx page count. */
  acknowledgedBlastRadius?: number;
  /** Enforce the blast-radius gate (default TRUE). The route passes the
   *  CMS_SECTION_VARIATIONS flag state — off-flag still versions (keeping
   *  currentVersion in sync) but is not gated, on-flag is enforced. */
  enforceBlastRadius?: boolean;
  changedBy?: string;
}

/**
 * Revert a variation to a previous version's look (World A — every live-linked
 * page moves at once). Returns the newly-created version row.
 *
 * @param organizationId REQUIRED — the org scope the variation was loaded under.
 *   A cross-org (or already-deleted) presetId is CMS_265; a targetVersion that
 *   does not exist for this preset is CMS_270 — including the narrow race where
 *   the preset is deleted BETWEEN the two reads (onDelete: Cascade takes its
 *   versions, so the target read finds nothing → CMS_270, not CMS_265); a shared
 *   variation whose acknowledgedBlastRadius does not match is CMS_262. All three
 *   are 404/409 at the route — same-org, no leak, no data loss either way.
 */
export async function revertPresetToVersion(
  db: unknown,
  organizationId: string,
  presetId: string,
  input: RevertPresetInput,
  callbacks?: CmsMutationCallbacks,
): Promise<Record<string, unknown>> {
  const prisma: RevertModelClient = asCmsStorage(db);

  // 1. Resolve the preset ORG-SCOPED. A cross-org or already-deleted preset is
  //    CMS_265 — the SAME not-found code createPresetVersion mints in-tx.
  //    Ordering matters: check the preset FIRST so a cross-org id can never leak
  //    a version's existence through a CMS_270-vs-CMS_265 distinction. (A preset
  //    deleted in the narrow window BEFORE step 2's read cascades its versions,
  //    so that same-org race surfaces as CMS_270 in step 2, not CMS_265 — both
  //    are a 404 to the caller, so nothing misleads and nothing leaks.)
  const preset = await prisma.cmsSectionPreset.findFirst({ where: { id: presetId, organizationId } });
  if (!preset) {
    const err = cmsError('CMS_265', { presetId, organizationId });
    throw new Error(`[${err.ref}] ${err.description}`);
  }

  // 2. Resolve the target version WITHIN the org-verified preset. History is
  //    append-only and immutable (no version row is ever updated or deleted), so
  //    reading it outside the write transaction is race-free: the look we revert
  //    to cannot change under us. A missing target is CMS_270 — its OWN code, so
  //    the diagnostic never conflates "no such version" with "no such variation"
  //    (the CMS_150/155 lesson) or with the infra wrap.
  const target = await prisma.cmsSectionPresetVersion.findFirst({ where: { presetId, version: input.targetVersion } });
  if (!target) {
    const err = cmsError('CMS_270', { presetId, organizationId, targetVersion: input.targetVersion });
    throw new Error(`[${err.ref}] ${err.description}`);
  }
  const oldLook = target.props;
  if (oldLook == null || typeof oldLook !== 'object' || Array.isArray(oldLook)) {
    // A version's props is NOT NULL and was written as a look object; a non-object
    // here means corrupt history. Fail with CMS_270's not-restorable framing
    // (bad target), never a misleading infra 500.
    const err = cmsError('CMS_270', { presetId, organizationId, targetVersion: input.targetVersion, error: 'target version props is not a plain object' });
    throw new Error(`[${err.ref}] ${err.description}: target version props is not a plain object`);
  }

  // 3. Rebuild the gallery-preview blob (preset.props): the REVERTED look +
  //    the variation's CURRENT example words. A version snapshots the LOOK ONLY
  //    (design rule 4 — words are per-page and never versioned), so a revert
  //    restores the look everywhere while leaving the non-versioned preview words
  //    alone. mergeLookWords is the exact inverse of splitLookWords, and look/
  //    words keys are disjoint, so neither half shadows the other.
  //    NOTE (preview-only TOCTOU, documented not a bug): currentWords is read
  //    here, outside createPresetVersion's write transaction. A concurrent edit
  //    could change the example words in that window; the reverted LOOK is still
  //    applied atomically and every page renders look + its OWN words, so at
  //    worst the gallery preview shows briefly-stale EXAMPLE words — never wrong
  //    page content, never data loss. Words are not versioned, so there is no
  //    correct in-tx value to read anyway.
  const sectionType = preset.sectionType as string;
  const { words: currentWords } = splitLookWords(sectionType, preset.props as Record<string, unknown>);
  const mergedBlob = mergeLookWords(sectionType, oldLook as Record<string, unknown>, currentWords);

  // 4. Write the old look FORWARD via createPresetVersion — inheriting its in-tx
  //    max(version)+1 + P2002 retry, the currentVersionId repoint (World A), the
  //    blast-radius gate (CMS_262), and post-commit callback isolation. Its
  //    refusals (CMS_262 / CMS_265 / CMS_264 / CMS_266) propagate with their refs
  //    untouched; re-wrapping them here would bury the original diagnostic.
  return createPresetVersion(
    db,
    organizationId,
    presetId,
    {
      versionProps: oldLook as Record<string, unknown>,
      presetProps: mergedBlob,
      acknowledgedBlastRadius: input.acknowledgedBlastRadius,
      enforceBlastRadius: input.enforceBlastRadius,
      changedBy: input.changedBy,
      changeNote: `Reverted to version ${input.targetVersion}`,
    },
    callbacks,
  );
}
