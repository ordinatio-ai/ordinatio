// ===========================================
// CMS ARTIFACT ENGINE — Publish/Archive mutations
// ===========================================
// Status-transition mutations: publish (→ VERIFIED) and archive
// (→ DEPRECATED). Split out of artifact-mutations.ts (Task #79/W18C,
// Rule 1) — the draft-lifecycle create/update family lives in
// ./artifact-create-update.ts.
// ===========================================

import { cmsError, hasCmsRef } from '../errors';
import type { CmsMutationCallbacks } from '../types';
import type { PrismaLike } from './artifact-mutation-shared';
import { asCmsStorage } from '../storage/as-storage';

/**
 * Publish an artifact. Sets status to VERIFIED and publishedAt.
 *
 * @param organizationId — REQUIRED. Row resolution is org-scoped: a
 *   cross-org id behaves exactly like a nonexistent id (CMS_123).
 */
export async function publishArtifact(
  db: unknown,
  organizationId: string,
  id: string,
  publishedBy: string,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  let updated: Record<string, unknown>;
  try {
    // Check-then-write in one transaction: outside it, a concurrent
    // archive landing between the DEPRECATED check and this update would
    // be silently overwritten.
    updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.cmsArtifact.findFirst({ where: { id, organizationId } });
      if (!existing) {
        const err = cmsError('CMS_123', { id, organizationId });
        throw new Error(`[${err.ref}] ${err.description}`);
      }

      const status = existing.status as string;
      if (status === 'DEPRECATED') {
        // Deliberate refusal gets its OWN code — CMS_124 is the infra wrap
        // below; sharing one code made the two branches indistinguishable.
        const err = cmsError('CMS_126', { id, organizationId, currentStatus: status });
        throw new Error(`[${err.ref}] ${err.description}`);
      }

      return tx.cmsArtifact.update({
        where: { id },
        data: {
          status: 'VERIFIED',
          publishedAt: new Date(),
        },
      });
    });
  } catch (error) {
    if (hasCmsRef(error, 'CMS_123') || hasCmsRef(error, 'CMS_126')) throw error;
    const err = cmsError('CMS_124', { id, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Outside the wrap: write committed — see createArtifact.
  await callbacks?.emitEvent?.('cms.artifact_published', {
    id,
    title: updated.title,
    publishedBy,
  });

  await callbacks?.logActivity?.('CMS_CONTENT_PUBLISHED', `Published: ${updated.title}`, {
    artifactId: id,
    publishedBy,
  });

  return updated;
}

/**
 * Archive an artifact. Sets status to DEPRECATED.
 *
 * @param organizationId — REQUIRED. Row resolution is org-scoped: a
 *   cross-org id behaves exactly like a nonexistent id (CMS_123).
 */
export async function archiveArtifact(
  db: unknown,
  organizationId: string,
  id: string,
  callbacks?: CmsMutationCallbacks
): Promise<void> {
  const prisma: PrismaLike = asCmsStorage(db);

  let archivedTitle: unknown;
  try {
    // Same transaction shape as publishArtifact — the org-scoped check and
    // the write commit together.
    archivedTitle = await prisma.$transaction(async (tx) => {
      const existing = await tx.cmsArtifact.findFirst({ where: { id, organizationId } });
      if (!existing) {
        const err = cmsError('CMS_123', { id, organizationId });
        throw new Error(`[${err.ref}] ${err.description}`);
      }

      await tx.cmsArtifact.update({
        where: { id },
        data: { status: 'DEPRECATED' },
      });
      return existing.title;
    });
  } catch (error) {
    if (hasCmsRef(error, 'CMS_123')) throw error;
    const err = cmsError('CMS_125', { id, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Outside the wrap: write committed — see createArtifact.
  await callbacks?.emitEvent?.('cms.artifact_archived', {
    id,
    title: archivedTitle,
  });

  await callbacks?.logActivity?.('CMS_CONTENT_ARCHIVED', `Archived: ${archivedTitle}`, {
    artifactId: id,
  });
}
