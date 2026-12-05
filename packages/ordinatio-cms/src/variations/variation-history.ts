// ===========================================
// SECTION VARIATIONS V2 — VERSION HISTORY (undo/history, design rule 5)
// ===========================================
// The read side of undo: list a variation's versions, newest first, flagging the
// one that is currently live (currentVersionId). Feeds the history drawer — the
// owner browses the version list (who changed it, when, the note, which is live)
// and picks one to restore by its version NUMBER (POST .../revert). History is
// append-only (a revert adds a new version, never rewinds), so this list is the
// full audit trail.
//
// METADATA ONLY — deliberately NOT the look blob. A per-version VISUAL preview
// would mean rendering (up to HISTORY_PAGE_SIZE) iframe-scaled section previews
// at once, which is the wrong tradeoff for a list; restore is keyed by version
// number, not by shipping every past look. (A single on-demand preview of ONE
// selected version is a possible future affordance — it would fetch that
// version's props on expand, not eagerly for all of them.)
//
// ORG-SCOPED at the boundary: the parent preset is resolved under organizationId
// FIRST (a cross-org / deleted preset is CMS_265 → 404 at the route, never a leak
// of another org's version history); the version query is then scoped by that
// org-verified presetId. No query here runs unscoped.
// ===========================================
// DEPENDS ON: ../errors (cmsError)
// USED BY: sections/[type]/[presetId]/history route (GET)
// ===========================================

import { cmsError } from '../errors';
import { asCmsStorage } from '../storage/as-storage';

/** The minimal read surface the history list needs — injectable for tests. */
interface HistoryModelClient {
  cmsSectionPreset: {
    findFirst: (args: {
      where: { id: string; organizationId: string };
      select: { id: true; currentVersionId: true };
    }) => Promise<{ id: string; currentVersionId: string | null } | null>;
  };
  cmsSectionPresetVersion: {
    findMany: (args: {
      where: { presetId: string };
      orderBy: { version: 'desc' };
      take: number;
      select: { id: true; version: true; changedBy: true; changeNote: true; createdAt: true };
    }) => Promise<Array<{
      id: string;
      version: number;
      changedBy: string | null;
      changeNote: string | null;
      createdAt: Date;
    }>>;
  };
}

/** One entry in a variation's version history (metadata — no look blob). */
export interface PresetVersionSummary {
  id: string;
  version: number;
  changedBy: string | null;
  changeNote: string | null;
  createdAt: Date;
  /** True for the version currentVersionId points at — the one live right now. */
  isCurrent: boolean;
}

/**
 * The most versions the history list returns in one call. Undo is a
 * recent-history affordance — you revert to something you edited lately, not to
 * edit #300 — so an unbounded read on an append-only history (every edit AND
 * every revert adds a row) is a scale trap over a 10-year lifespan. Bounded to
 * the NEWEST N (the sibling artifacts/artifact-versions.ts getVersions takes the
 * same `take` stance). Older rows are retained in the DB — only the LIST is
 * capped, and since currentVersionId always points at the highest version
 * number, the live row is never dropped by the newest-N slice.
 */
export const HISTORY_PAGE_SIZE = 100;

/**
 * List a variation's versions, NEWEST first (capped at HISTORY_PAGE_SIZE),
 * marking the live one. Throws CMS_265 when the preset does not exist under this
 * org (mapped to 404).
 *
 * @param organizationId REQUIRED — the tenant boundary; the preset is resolved
 *   under it before any version is read.
 */
export async function listPresetVersions(
  db: unknown,
  organizationId: string,
  presetId: string,
): Promise<PresetVersionSummary[]> {
  const prisma: HistoryModelClient = asCmsStorage(db);

  // Org-scope the parent FIRST — the version list is only as safe as the preset
  // lookup that gates it. currentVersionId comes back here so each row can be
  // flagged live without a second query.
  const preset = await prisma.cmsSectionPreset.findFirst({
    where: { id: presetId, organizationId },
    select: { id: true, currentVersionId: true },
  });
  if (!preset) {
    const err = cmsError('CMS_265', { presetId, organizationId });
    throw new Error(`[${err.ref}] ${err.description}`);
  }

  const versions = await prisma.cmsSectionPresetVersion.findMany({
    where: { presetId },
    orderBy: { version: 'desc' },
    take: HISTORY_PAGE_SIZE,
    select: { id: true, version: true, changedBy: true, changeNote: true, createdAt: true },
  });

  return versions.map((v) => ({
    id: v.id,
    version: v.version,
    changedBy: v.changedBy,
    changeNote: v.changeNote,
    createdAt: v.createdAt,
    isCurrent: v.id === preset.currentVersionId,
  }));
}
