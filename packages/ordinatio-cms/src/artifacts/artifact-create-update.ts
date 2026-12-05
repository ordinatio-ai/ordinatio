// ===========================================
// CMS ARTIFACT ENGINE — Create/Update mutations
// ===========================================
// Draft-lifecycle mutations: create a new artifact (auto-creates version 1)
// and update an existing one (auto-creates a new version if body changed).
// Split out of artifact-mutations.ts (Task #79/W18C, Rule 1) — the
// publish/archive status-transition family lives in
// ./artifact-publish-archive.ts.
// ===========================================

import { cmsError, hasCmsRef } from '../errors';
import type { CmsMutationCallbacks } from '../types';
import { CreateArtifactSchema, UpdateArtifactSchema, type CreateArtifactInput, type UpdateArtifactInput } from './schemas';
import type { PrismaLike } from './artifact-mutation-shared';
import { withVersionRaceRetry, isP2002 } from './artifact-mutation-shared';
import { asCmsStorage } from '../storage/as-storage';

/**
 * Create a new artifact (content piece).
 * Auto-creates version 1 with the initial body.
 *
 * @param organizationId — REQUIRED. Stamped onto the new row and used in
 *   the per-org slug-uniqueness check (@@unique([contentType, slug,
 *   organizationId])). '' is the schema default for legacy/pre-tenant rows
 *   and for extraction consumers without multi-tenancy only — pass the real
 *   org id in multi-tenant contexts.
 */
export async function createArtifact(
  db: unknown,
  organizationId: string,
  input: CreateArtifactInput,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  let result: Record<string, unknown>;
  try {
    const validated = CreateArtifactSchema.parse(input);

    // Check slug uniqueness within content type + organization
    const existing = await prisma.cmsArtifact.findUnique({
      where: { contentType_slug_organizationId: { contentType: validated.contentType, slug: validated.slug, organizationId } },
    });
    if (existing) {
      const err = cmsError('CMS_121', { contentType: validated.contentType, slug: validated.slug, organizationId });
      throw new Error(`[${err.ref}] ${err.description}`);
    }

    // Artifact + version 1 + currentVersionId commit atomically: unwrapped,
    // a mid-flight failure left a bodyless artifact or a dangling
    // currentVersionId. Version 1 needs no race handling — the artifact
    // row is created in this same transaction, so no concurrent writer can
    // see it yet.
    result = await prisma.$transaction(async (tx) => {
      const artifact = await tx.cmsArtifact.create({
        data: {
          contentType: validated.contentType,
          title: validated.title,
          slug: validated.slug,
          summary: validated.summary ?? null,
          status: 'DRAFT',
          authorId: validated.authorId ?? null,
          schemaTypeId: validated.schemaTypeId ?? null,
          tags: validated.tags ?? [],
          metadata: validated.metadata ?? null,
          organizationId,
        },
      });

      if (validated.bodyHtml || validated.bodyJson) {
        const version = await tx.cmsArtifactVersion.create({
          data: {
            artifactId: artifact.id as string,
            version: 1,
            bodyHtml: validated.bodyHtml ?? null,
            bodyJson: validated.bodyJson ?? null,
            changedBy: validated.authorId ?? null,
            changeNote: 'Initial draft',
          },
        });

        await tx.cmsArtifact.update({
          where: { id: artifact.id as string },
          data: { currentVersionId: version.id as string },
        });
      }

      return artifact;
    });
  } catch (error) {
    if (hasCmsRef(error, 'CMS_121')) throw error;
    if (isP2002(error)) {
      // A concurrent create slipped past the findUnique pre-check and the
      // compound unique fired — the same slug conflict as the pre-check,
      // so the same code: callers map CMS_121 to a user-correctable 409.
      // (The only other unique in this transaction is [artifactId, version],
      // unreachable for a brand-new artifact.)
      const err = cmsError('CMS_121', { contentType: input?.contentType, slug: input?.slug, organizationId, error: String(error) });
      throw new Error(`[${err.ref}] ${err.description}`);
    }
    // Context stays slim: identifying fields + org, never the full input
    // (bodyHtml can be hundreds of KB and has no diagnostic value here).
    const err = cmsError('CMS_120', { contentType: input?.contentType, slug: input?.slug, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Outside the wrap on purpose (same rule as asset-mutations): the rows are
  // committed — a failing consumer callback must propagate as the CALLER's
  // error, never as a CMS_120 that reads like the write failed.
  await callbacks?.emitEvent?.('cms.artifact_created', {
    id: result.id,
    contentType: result.contentType,
    title: result.title,
    slug: result.slug,
  });

  await callbacks?.logActivity?.('CMS_CONTENT_CREATED', `Created ${result.contentType}: ${result.title}`, {
    artifactId: result.id,
    contentType: result.contentType,
  });

  return result;
}

/**
 * Update an artifact. Auto-creates a new version if body changed.
 *
 * @param organizationId — REQUIRED. Row resolution is org-scoped: a
 *   cross-org id behaves exactly like a nonexistent id (CMS_123).
 */
export async function updateArtifact(
  db: unknown,
  organizationId: string,
  id: string,
  input: UpdateArtifactInput,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  let updated: Record<string, unknown>;
  let newVersionNumber: number | null = null;
  try {
    const validated = UpdateArtifactSchema.parse(input);

    // Version create + artifact update commit atomically, with the number
    // read as max(version)+1 INSIDE the transaction (count()+1 raced
    // concurrently and collided after history gaps). The unique-constraint
    // loser re-runs the whole transaction — including the org-scoped row
    // resolution — against the winner's committed state.
    const committed = await withVersionRaceRetry(() =>
      prisma.$transaction(async (tx) => {
        const existing = await tx.cmsArtifact.findFirst({ where: { id, organizationId } });
        if (!existing) {
          const err = cmsError('CMS_123', { id, organizationId });
          throw new Error(`[${err.ref}] ${err.description}`);
        }

        const data: Record<string, unknown> = {};
        if (validated.title !== undefined) data.title = validated.title;
        if (validated.summary !== undefined) data.summary = validated.summary;
        if (validated.tags !== undefined) data.tags = validated.tags;
        if (validated.metadata !== undefined) data.metadata = validated.metadata;

        let versionNumber: number | null = null;
        if (validated.bodyHtml !== undefined || validated.bodyJson !== undefined) {
          const latest = await tx.cmsArtifactVersion.findFirst({
            where: { artifactId: id },
            orderBy: { version: 'desc' },
          });
          const nextVersion = ((latest?.version as number | undefined) ?? 0) + 1;

          const version = await tx.cmsArtifactVersion.create({
            data: {
              artifactId: id,
              version: nextVersion,
              bodyHtml: validated.bodyHtml ?? null,
              bodyJson: validated.bodyJson ?? null,
              changedBy: validated.changedBy ?? null,
              changeNote: validated.changeNote ?? null,
            },
          });

          data.currentVersionId = version.id as string;
          versionNumber = nextVersion;
        }

        const row = await tx.cmsArtifact.update({ where: { id }, data });
        return { row, versionNumber };
      })
    );

    updated = committed.row;
    newVersionNumber = committed.versionNumber;
  } catch (error) {
    if (hasCmsRef(error, 'CMS_123')) throw error;
    const err = cmsError('CMS_122', { id, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Outside the wrap: writes committed — see createArtifact.
  if (newVersionNumber !== null) {
    await callbacks?.emitEvent?.('cms.artifact_version_created', {
      artifactId: id,
      version: newVersionNumber,
    });
  }

  await callbacks?.emitEvent?.('cms.artifact_updated', {
    id,
    title: updated.title,
  });

  await callbacks?.logActivity?.('CMS_CONTENT_UPDATED', `Updated: ${updated.title}`, {
    artifactId: id,
  });

  return updated;
}
