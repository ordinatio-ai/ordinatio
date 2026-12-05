// ===========================================
// SECTION VARIATIONS V2 — VERSIONED EDIT (World A, design rule 1)
// ===========================================
// Editing a variation writes a NEW immutable version (CmsSectionPresetVersion)
// and repoints CmsSectionPreset.currentVersionId — so EVERY page live-linked to
// the variation renders the new look at once (World A). No per-page copies; the
// only copy in the whole model is a fork (a separate POST).
//
// A variation's authoritative LOOK is currentVersion.props. The version stores
// the LOOK; the parent preset's `props` keeps the FULL blob the gallery renders
// its preview from (look + example words), updated in the SAME transaction so
// the gallery preview and the live look never drift. Metadata (name/description/
// sortOrder) rides the same transaction too, so a props+rename edit is atomic.
//
// THE BLAST-RADIUS GATE IS ENFORCED HERE, not only at the route. A World-A edit
// changes every live-linked page; this function re-counts the affected pages
// INSIDE the transaction and REFUSES (CMS_262) unless the caller passed an
// acknowledgedBlastRadius equal to that in-tx count. The route surfaces the
// friendly 409 + page list, but the safety invariant lives with the mutation:
// a future second caller cannot skip it, and the in-tx re-count is TOCTOU-safe
// (a page that live-linked between the route's pre-check and this write flips
// the count, so a stale acknowledgement is refused, not silently over-applied).
//
// Mirrors artifacts/artifact-versions.ts createVersion (the reviewed W2A #16
// pattern): input validated up front, max(version)+1 read INSIDE the transaction
// (count()+1 races and collides after a history gap), bounded P2002 re-run for
// the version-number race, and currentVersionId repoint atomic with the version
// create. The success callback fires OUTSIDE the transaction wrap AND is isolated
// (a throwing consumer callback is swallowed, never rethrown) — emitEvent is a
// must-not-throw contract, so a post-commit side-effect failure can never make a
// COMMITTED write look failed and provoke a duplicate-minting retry (the #48.1 fix).
// ===========================================
// DEPENDS ON: ../errors (cmsError, hasCmsRef), ../types (CmsMutationCallbacks)
// USED BY: sections/[type]/[presetId] route PATCH (versioned edit)
// ===========================================

import { cmsError, hasCmsRef } from '../errors';
import type { CmsMutationCallbacks } from '../types';
import { uniqueViolationColumns } from '../storage/violations';
import { asCmsStorage } from '../storage/as-storage';

interface PresetModelClient {
  cmsSectionPreset: {
    findFirst: (args: { where: { id: string; organizationId: string } }) => Promise<Record<string, unknown> | null>;
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
  };
  cmsSectionPresetVersion: {
    findFirst: (args: { where: { presetId: string }; orderBy?: Record<string, unknown> }) => Promise<Record<string, unknown> | null>;
    create: (args: { data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
  };
  cmsViewSlot: {
    // The in-tx blast-radius count — org-scoped through the view relation.
    findMany: (args: { where: { presetId: string; view: { organizationId: string } }; select: { viewId: true } }) => Promise<Array<{ viewId: string }>>;
  };
}

interface PresetPrismaLike extends PresetModelClient {
  $transaction: <T>(fn: (tx: PresetModelClient) => Promise<T>) => Promise<T>;
}

/** Optional preset-row metadata written atomically with the version. */
export interface PresetMetaEdit {
  name?: string;
  description?: string | null;
  sortOrder?: number;
}

export interface CreatePresetVersionInput {
  /** The LOOK snapshot stored on the new version (currentVersion.props). NOT NULL. */
  versionProps: Record<string, unknown>;
  /** The FULL blob the gallery preview renders — written to preset.props in the
   *  same transaction so preview and live look stay consistent. Omit to leave
   *  preset.props unchanged. */
  presetProps?: Record<string, unknown>;
  /** name/description/sortOrder — written in the SAME transaction (atomic with
   *  the version), so a props+rename edit can never half-apply. */
  presetMeta?: PresetMetaEdit;
  /** The blast-radius the caller acknowledged. When enforceBlastRadius is true
   *  and the in-tx page count is ≥ 1 this MUST equal it or the write is refused
   *  (CMS_262). */
  acknowledgedBlastRadius?: number;
  /** Whether to enforce the blast-radius confirmation gate (default TRUE). As of
   *  #61 the caller (variation-edit-service.ts) always passes true — the
   *  confirmation gate is FLAG-INDEPENDENT (mirrors the #52 master lock): a
   *  variation with ≥1 real live-link is refused regardless of the org's
   *  CMS_SECTION_VARIATIONS state, so toggling the flag off can never turn an
   *  edit into a silent fan-out. Kept as a parameter (not hardcoded here) so the
   *  engine itself doesn't assume who calls it; an unshared variation (pageCount
   *  0, checked below) is never refused either way. */
  enforceBlastRadius?: boolean;
  changedBy?: string;
  changeNote?: string;
}

/** Prisma error code, if any — duck-typed (the engine takes an injected client
 *  and must not import @prisma/client). */
function prismaErrorCode(error: unknown): string | undefined {
  return (error as { code?: string } | null)?.code;
}

/**
 * True ONLY for a P2002 on the version-number unique index ([presetId, version])
 * — the collision the retry rides. A P2002 on any OTHER unique index (notably the
 * [sectionType, organizationId, name] name constraint that a props+rename edit
 * can hit) is a DETERMINISTIC caller conflict, not a race: retrying it is
 * pointless (it fails identically every attempt) and it must propagate so the
 * route maps a name clash to a 409, never a 500.
 *
 * `version` must be one of the violated key's columns EXACTLY, not a substring:
 * a column like `conversionRate` or `revisionId` (which merely *contains* the
 * letters "version") must never be taken for the retryable version race. A
 * failure that does not name its columns fails safe to NOT-a-race (propagate,
 * don't spin the retry).
 */
function isVersionNumberRace(error: unknown): boolean {
  return uniqueViolationColumns(error)?.includes('version') ?? false;
}

/**
 * Bounded re-run for the version-number race — identical bound and rationale to
 * artifact-versions.ts withVersionRaceRetry (the wave's file-ownership boundary
 * forbids sharing a module across the artifacts/variations layers; unify when
 * one unfreezes). Two concurrent edits can read the same max(version);
 * @@unique([presetId, version]) rejects the loser with P2002 and the WHOLE
 * transaction re-runs against the winner's committed row. Three attempts. Only
 * the version-number P2002 retries — a name-constraint P2002 propagates at once.
 */
async function withVersionRaceRetry<T>(run: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (!isVersionNumberRace(error)) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

/**
 * Write a new version of a variation's look and repoint currentVersionId
 * (World A), enforcing the blast-radius acknowledgement in-transaction. The
 * parent preset is resolved org-scoped INSIDE the transaction: a cross-org (or
 * concurrently-deleted) presetId is CMS_265. A shared variation (≥1 live-linked
 * page) whose acknowledgedBlastRadius does not match the in-tx page count is
 * CMS_262. Returns the created version row.
 *
 * @param organizationId REQUIRED — the org scope the variation was loaded under.
 */
export async function createPresetVersion(
  db: unknown,
  organizationId: string,
  presetId: string,
  input: CreatePresetVersionInput,
  callbacks?: CmsMutationCallbacks,
): Promise<Record<string, unknown>> {
  // Validate up front (the sibling createVersion parses a schema): versionProps
  // is stored NOT NULL and read back as the look, so a non-object here would
  // corrupt the render contract for an extract-ready caller that doesn't build
  // it via splitLookWords the way the route does.
  if (input.versionProps == null || typeof input.versionProps !== 'object' || Array.isArray(input.versionProps)) {
    // Bad INPUT (400), NOT an infra failure (CMS_264/500) — the caller sent junk,
    // caught before the transaction. Distinct code so the diagnostic never lies.
    const err = cmsError('CMS_266', { presetId, organizationId, error: 'versionProps must be a plain object' });
    throw new Error(`[${err.ref}] ${err.description}: versionProps must be a plain object`);
  }

  const prisma: PresetPrismaLike = asCmsStorage(db);

  let created: Record<string, unknown>;
  let createdVersionNumber: number;
  let createdChangeNote: string | undefined;
  try {
    const committed = await withVersionRaceRetry(() =>
      prisma.$transaction(async (tx) => {
        const preset = await tx.cmsSectionPreset.findFirst({ where: { id: presetId, organizationId } });
        if (!preset) {
          // Not-found gets its OWN code — CMS_264 is the infra wrap below;
          // sharing one made the diagnostic lie about the failure (the
          // createVersion CMS_150/155 lesson).
          const err = cmsError('CMS_265', { presetId, organizationId });
          throw new Error(`[${err.ref}] ${err.description}`);
        }

        // Blast-radius gate (defense-in-depth, TOCTOU-safe): count the DISTINCT
        // live-linked pages inside this transaction and refuse a shared edit
        // whose acknowledgement doesn't match — the safety invariant co-located
        // with the mutation it guards.
        const linkedSlots = await tx.cmsViewSlot.findMany({
          where: { presetId, view: { organizationId } },
          select: { viewId: true },
        });
        const pageCount = new Set(linkedSlots.map((s) => s.viewId)).size;
        if ((input.enforceBlastRadius ?? true) && pageCount >= 1 && input.acknowledgedBlastRadius !== pageCount) {
          const err = cmsError('CMS_262', { presetId, organizationId, pageCount });
          throw new Error(`[${err.ref}] ${err.description}`);
        }

        const latest = await tx.cmsSectionPresetVersion.findFirst({
          where: { presetId },
          orderBy: { version: 'desc' },
        });
        const nextVersion = ((latest?.version as number | undefined) ?? 0) + 1;

        const version = await tx.cmsSectionPresetVersion.create({
          data: {
            presetId,
            version: nextVersion,
            props: input.versionProps,
            changedBy: input.changedBy ?? null,
            changeNote: input.changeNote ?? null,
          },
        });

        // Repoint currentVersionId (World A), keep preset.props (gallery preview)
        // in sync, and apply any metadata — all in this transaction so nothing
        // can half-apply.
        await tx.cmsSectionPreset.update({
          where: { id: presetId },
          data: {
            currentVersionId: version.id as string,
            ...(input.presetProps !== undefined ? { props: input.presetProps } : {}),
            ...(input.presetMeta ?? {}),
          },
        });

        return { version, nextVersion };
      }),
    );

    created = committed.version;
    createdVersionNumber = committed.nextVersion;
    createdChangeNote = input.changeNote;
  } catch (error) {
    // Refusals (265 not-found, 262 blast-radius) pass through with their ref;
    // only genuine infra failures become CMS_264.
    if (hasCmsRef(error, 'CMS_265') || hasCmsRef(error, 'CMS_262')) throw error;
    // A name-collision P2002 (props+rename to a taken name) is a caller conflict,
    // not infra — propagate the RAW Prisma error so the route maps it to a 409
    // (CMS_237 "name already exists"), never a misleading CMS_264/500. Any P2002
    // reaching here IS a name collision: the version-number race is retried and
    // re-run inside withVersionRaceRetry, so it only lands here if it exhausted
    // its attempts (genuine contention → the CMS_264 infra wrap below).
    if (prismaErrorCode(error) === 'P2002' && !isVersionNumberRace(error)) throw error;
    // A row deleted BETWEEN the in-tx findFirst and the in-tx update surfaces as
    // P2025 — a not-found race, not infra: CMS_265 (→404), symmetric with the
    // pre-read cross-org/not-found check so the header's "concurrently-deleted →
    // CMS_265" claim holds for the mid-transaction window too.
    if (prismaErrorCode(error) === 'P2025') {
      const nf = cmsError('CMS_265', { presetId, organizationId });
      throw new Error(`[${nf.ref}] ${nf.description}`);
    }
    const err = cmsError('CMS_264', { presetId, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // The write COMMITTED. emitEvent is a MUST-NOT-THROW contract (the host's sink
  // self-catches — see variation-edit-service.ts cmsVariationCallbacks); this
  // catch is the defense-in-depth backstop for a misbehaving sink. A post-commit
  // callback that throws must NOT make this succeeded write look failed — that
  // would send the route a 500 and a caller could retry, minting a DUPLICATE
  // version. So the throw is swallowed HERE at the boundary. This is NOT the
  // bare-catch anti-pattern: a genuine WRITE error threw inside the tx above WITH
  // a ref; the write already succeeded and only its side-effect failed. The engine
  // is logger-less by design (extract-ready), so it cannot log the swallowed error
  // itself — that responsibility sits with the sink's own try/catch. Bind, don't rethrow.
  try {
    await callbacks?.emitEvent?.('cms.preset_version_created', {
      presetId,
      version: createdVersionNumber,
      changeNote: createdChangeNote,
    });
  } catch (callbackError) {
    void callbackError;
  }

  return created;
}
