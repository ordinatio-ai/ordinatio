// ===========================================
// CMS ARTIFACT ENGINE — Versioning
// ===========================================
// Immutable version history for content.
// Every body change creates a new version.
// Rollback creates a new version from an old one.
// ===========================================

import { cmsError, hasCmsRef } from '../errors';
import type { CmsMutationCallbacks } from '../types';
import { CreateVersionSchema, type CreateVersionInput } from './schemas';
import { asCmsStorage } from '../storage/as-storage';

interface ModelClient {
  cmsArtifact: {
    // CmsArtifactVersion has no organizationId column — scope travels
    // through the parent artifact, resolved with this org-pinned shape
    // (CMS-7 sibling S1-016/S2-015). A bare-id lookup cannot compile.
    findFirst: (args: { where: { id: string; organizationId: string } }) => Promise<Record<string, unknown> | null>;
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
  };
  cmsArtifactVersion: {
    create: (args: { data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
    findMany: (args: { where: Record<string, unknown>; orderBy?: Record<string, unknown>; take?: number; skip?: number }) => Promise<Record<string, unknown>[]>;
    findFirst: (args: { where: Record<string, unknown>; orderBy?: Record<string, unknown> }) => Promise<Record<string, unknown> | null>;
    count: (args: { where: Record<string, unknown> }) => Promise<number>;
  };
}

interface PrismaLike extends ModelClient {
  // Multi-write flows (version create + currentVersionId link) commit
  // atomically — the callback receives a tx-scoped client.
  $transaction: <T>(fn: (tx: ModelClient) => Promise<T>) => Promise<T>;
}

/**
 * Bounded re-run for the version-number race: two concurrent transactions
 * can read the same max(version); @@unique([artifactId, version]) rejects
 * the loser with P2002 and the WHOLE transaction re-runs against the
 * winner's committed row. Three attempts is the bound — persistent P2002
 * beyond that is not the race and falls to the caller's infra wrap.
 * (Mirrored in artifact-mutations.ts — the wave's file-ownership boundary
 * forbids a new shared module; unify when the artifacts layer unfreezes.)
 */
async function withVersionRaceRetry<T>(run: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await run();
    } catch (error) {
      if ((error as { code?: string } | null)?.code !== 'P2002') throw error;
      lastError = error;
    }
  }
  throw lastError;
}

/**
 * Create a new version for an artifact.
 *
 * @param organizationId — REQUIRED. The parent artifact is resolved
 *   org-scoped: a cross-org artifactId behaves exactly like a nonexistent
 *   one (CMS_155).
 * @param options.refuseStatuses — statuses that refuse the write with
 *   CMS_156, checked on the IN-TRANSACTION artifact read. Callers with a
 *   status precondition (rollbackToVersion's DEPRECATED refusal) must pass
 *   it here instead of pre-checking outside the transaction — the outside
 *   check races a concurrent status change (the W2A residual).
 */
export async function createVersion(
  db: unknown,
  organizationId: string,
  artifactId: string,
  input: CreateVersionInput,
  callbacks?: CmsMutationCallbacks,
  options?: { refuseStatuses?: string[] }
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  let created: Record<string, unknown>;
  let createdVersionNumber: number;
  let createdChangeNote: string | undefined;
  try {
    const validated = CreateVersionSchema.parse(input);

    // Version create + currentVersionId link commit atomically: unwrapped,
    // a mid-flight failure left currentVersionId stale or a version row
    // orphaned. The number is max(version)+1 read INSIDE the transaction —
    // count()+1 both races concurrently and mints collisions after any
    // history gap.
    const committed = await withVersionRaceRetry(() =>
      prisma.$transaction(async (tx) => {
        const artifact = await tx.cmsArtifact.findFirst({ where: { id: artifactId, organizationId } });
        if (!artifact) {
          // Not-found gets its OWN code — CMS_150 is the infra wrap below;
          // sharing one code made the diagnostic object lie about the failure.
          const err = cmsError('CMS_155', { artifactId, organizationId });
          throw new Error(`[${err.ref}] ${err.description}`);
        }

        if (options?.refuseStatuses?.includes(artifact.status as string)) {
          // Deliberate refusal, checked against the status THIS transaction
          // sees — immune to a concurrent status change.
          const err = cmsError('CMS_156', { artifactId, organizationId, status: artifact.status });
          throw new Error(`[${err.ref}] ${err.description}`);
        }

        const latest = await tx.cmsArtifactVersion.findFirst({
          where: { artifactId },
          orderBy: { version: 'desc' },
        });
        const nextVersion = ((latest?.version as number | undefined) ?? 0) + 1;

        const version = await tx.cmsArtifactVersion.create({
          data: {
            artifactId,
            version: nextVersion,
            bodyHtml: validated.bodyHtml ?? null,
            bodyJson: validated.bodyJson ?? null,
            changedBy: validated.changedBy ?? null,
            changeNote: validated.changeNote ?? null,
          },
        });

        // Point the artifact at its new latest version — same transaction.
        await tx.cmsArtifact.update({
          where: { id: artifactId },
          data: { currentVersionId: version.id as string },
        });

        return { version, nextVersion };
      })
    );

    created = committed.version;
    createdVersionNumber = committed.nextVersion;
    createdChangeNote = validated.changeNote;
  } catch (error) {
    if (hasCmsRef(error, 'CMS_155') || hasCmsRef(error, 'CMS_156')) throw error;
    const err = cmsError('CMS_150', { artifactId, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Outside the wrap: writes committed — a failing consumer callback must
  // propagate as the CALLER's error, never as a CMS_150 write-failure.
  await callbacks?.emitEvent?.('cms.artifact_version_created', {
    artifactId,
    version: createdVersionNumber,
    changeNote: createdChangeNote,
  });

  return created;
}

/**
 * Get all versions of an artifact, newest first.
 *
 * @param organizationId — REQUIRED. A cross-org artifactId returns the
 *   same empty result as a nonexistent one — version content never leaks
 *   across orgs.
 */
export async function getVersions(
  db: unknown,
  organizationId: string,
  artifactId: string,
  options?: { limit?: number; offset?: number }
): Promise<{ versions: Record<string, unknown>[]; total: number }> {
  const prisma: PrismaLike = asCmsStorage(db);
  const { limit = 50, offset = 0 } = options ?? {};

  try {
    const artifact = await prisma.cmsArtifact.findFirst({ where: { id: artifactId, organizationId } });
    if (!artifact) {
      return { versions: [], total: 0 };
    }

    const [versions, total] = await Promise.all([
      prisma.cmsArtifactVersion.findMany({
        where: { artifactId },
        orderBy: { version: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.cmsArtifactVersion.count({ where: { artifactId } }),
    ]);

    return { versions, total };
  } catch (error) {
    const err = cmsError('CMS_151', { artifactId, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Get a specific version of an artifact.
 *
 * @param organizationId — REQUIRED. A cross-org artifactId is CMS_152
 *   not-found — indistinguishable from a missing version, so probing ids
 *   reveals nothing.
 */
export async function getVersion(
  db: unknown,
  organizationId: string,
  artifactId: string,
  versionNumber: number
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  try {
    const artifact = await prisma.cmsArtifact.findFirst({ where: { id: artifactId, organizationId } });
    if (!artifact) {
      const err = cmsError('CMS_152', { artifactId, organizationId, version: versionNumber });
      throw new Error(`[${err.ref}] ${err.description}`);
    }

    const version = await prisma.cmsArtifactVersion.findFirst({
      where: { artifactId, version: versionNumber },
    });

    if (!version) {
      const err = cmsError('CMS_152', { artifactId, organizationId, version: versionNumber });
      throw new Error(`[${err.ref}] ${err.description}`);
    }

    return version;
  } catch (error) {
    // Not-found passes through untouched; anything else (connection
    // failure, Prisma error) gets its own ref instead of escaping raw.
    if (hasCmsRef(error, 'CMS_152')) throw error;
    const err = cmsError('CMS_154', { artifactId, organizationId, version: versionNumber, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Rollback to a previous version by creating a new version
 * with the old version's content. Never mutates history.
 *
 * @param organizationId — REQUIRED. The parent artifact is resolved
 *   org-scoped: a cross-org artifactId behaves exactly like a nonexistent
 *   one (CMS_155); a DEPRECATED artifact is refused with CMS_156.
 */
export async function rollbackToVersion(
  db: unknown,
  organizationId: string,
  artifactId: string,
  targetVersion: number,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  try {
    const artifact = await prisma.cmsArtifact.findFirst({ where: { id: artifactId, organizationId } });
    if (!artifact) {
      const err = cmsError('CMS_155', { artifactId, organizationId });
      throw new Error(`[${err.ref}] ${err.description}`);
    }

    const oldVersion = await prisma.cmsArtifactVersion.findFirst({
      where: { artifactId, version: targetVersion },
    });

    if (!oldVersion) {
      const err = cmsError('CMS_152', { artifactId, organizationId, version: targetVersion });
      throw new Error(`[${err.ref}] ${err.description}`);
    }

    // Create a new version with the old content (immutable history).
    // DB nulls become undefined here: CreateVersionSchema's optional
    // fields reject a null literal, so a bodyJson-only version's null
    // bodyHtml would otherwise kill the rollback as a misleading CMS_150.
    // The DEPRECATED refusal (CMS_156) rides createVersion's IN-TX read
    // via refuseStatuses — an outside pre-check raced a concurrent
    // deprecation (the W2A check-then-act residual, closed here).
    const newVersion = await createVersion(db, organizationId, artifactId, {
      bodyHtml: (oldVersion.bodyHtml ?? undefined) as string | undefined,
      bodyJson: (oldVersion.bodyJson ?? undefined) as Record<string, unknown> | undefined,
      changeNote: `Rolled back to version ${targetVersion}`,
    }, callbacks, { refuseStatuses: ['DEPRECATED'] });

    return newVersion;
  } catch (error) {
    // CMS_155 passes through too (the delegated createVersion re-resolves
    // the artifact org-scoped and can throw it if the row vanishes between
    // the two lookups), as does createVersion's own CMS_150 infra wrap —
    // double-wrapping either as CMS_153 would bury the original ref.
    if (hasCmsRef(error, 'CMS_150') || hasCmsRef(error, 'CMS_152') || hasCmsRef(error, 'CMS_155') || hasCmsRef(error, 'CMS_156')) throw error;
    const err = cmsError('CMS_153', { artifactId, organizationId, targetVersion, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
