// ===========================================
// CMS DEPENDENCY TRACKER — Mutations
// ===========================================
// Register and manage dependencies between
// artifacts and entity facts. When a fact changes,
// dependent artifacts can be marked stale.
// ===========================================

import { cmsError, hasCmsRef } from '../errors';
import type { CmsMutationCallbacks } from '../types';
import { scanForReferences } from './dependency-scanner';
import { asCmsStorage } from '../storage/as-storage';

interface ModelClient {
  cmsArtifact: {
    findFirst: (args: { where: Record<string, unknown> }) => Promise<Record<string, unknown> | null>;
  };
  cmsDependency: {
    createMany: (args: { data: Record<string, unknown>[] }) => Promise<{ count: number }>;
    deleteMany: (args: { where: Record<string, unknown> }) => Promise<{ count: number }>;
    findMany: (args: { where: Record<string, unknown> }) => Promise<Record<string, unknown>[]>;
    updateMany: (args: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<{ count: number }>;
  };
}

interface PrismaLike extends ModelClient {
  // The refresh's read → delete → create flow commits atomically — the
  // callback receives a tx-scoped client.
  $transaction: <T>(fn: (tx: ModelClient) => Promise<T>) => Promise<T>;
}

/**
 * Bounded re-run for the concurrent-refresh race: two refreshes can both
 * read `existing`, and the loser's createMany hits
 * @@unique([artifactId, targetEntityType, targetEntityId, targetFieldKey])
 * with P2002 — re-running sees the winner's committed rows and skips them.
 * (Third mirror of this helper — artifact-versions/-mutations carry the
 * others; the wave's file-ownership boundary forbids a shared module.)
 */
async function withRefreshRaceRetry<T>(run: () => Promise<T>): Promise<T> {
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
 * Refresh dependencies for an artifact by scanning its content.
 * Removes old dependencies and creates new ones from entity references.
 *
 * The whole flow runs in ONE transaction: unwrapped, a mid-flight failure
 * left the graph half-refreshed with nothing to signal it. Concurrency
 * honesty: the compound unique backstops races for refs WITH a fieldKey
 * (P2002 → bounded re-run); refs WITHOUT one are NOT backstopped
 * (targetFieldKey is nullable and Postgres treats NULLs as distinct), so
 * a concurrent double-insert of a no-field ref can land — the duplicate
 * sweep below self-heals it on the next refresh of the same artifact.
 */
export async function refreshDependencies(
  db: unknown,
  organizationId: string,
  artifactId: string,
  content: string,
  callbacks?: CmsMutationCallbacks
): Promise<{ added: number; removed: number; total: number }> {
  const prisma: PrismaLike = asCmsStorage(db);
  const refs = scanForReferences(content);

  let added = 0;
  let removedCount = 0;
  try {
    ({ added, removedCount } = await withRefreshRaceRetry(() =>
      prisma.$transaction(async (tx) => {
        // Task #32 org threading: the owning artifact is resolved
        // ORG-SCOPED before any dependency rows are touched — a cross-org
        // artifactId behaves exactly like a nonexistent one (CMS_123).
        // CmsDependency has no org column; scope travels through here.
        const artifact = await tx.cmsArtifact.findFirst({
          where: { id: artifactId, organizationId },
        });
        if (!artifact) {
          const err = cmsError('CMS_123', { artifactId, organizationId });
          throw new Error(`[${err.ref}] ${err.description}`);
        }

        const existing = await tx.cmsDependency.findMany({
          where: { artifactId },
        });

        const keyOf = (d: Record<string, unknown>) =>
          `${d.targetEntityType}.${d.targetEntityId}.${d.targetFieldKey ?? '*'}`;
        const newKeys = new Set(
          refs.map(r => `${r.entityType}.${r.entityId}.${r.fieldKey ?? '*'}`)
        );

        // Remove stale rows AND duplicate rows beyond the first per key —
        // the self-heal for NULL-fieldKey double-inserts described above.
        const keptKeys = new Set<string>();
        const toRemove = existing.filter(d => {
          const key = keyOf(d);
          if (!newKeys.has(key) || keptKeys.has(key)) return true;
          keptKeys.add(key);
          return false;
        });
        if (toRemove.length > 0) {
          await tx.cmsDependency.deleteMany({
            where: { id: { in: toRemove.map(d => d.id as string) } },
          });
        }

        // Add the genuinely-new references in one statement.
        const toAdd = refs.filter(r => !keptKeys.has(`${r.entityType}.${r.entityId}.${r.fieldKey ?? '*'}`));
        if (toAdd.length > 0) {
          await tx.cmsDependency.createMany({
            data: toAdd.map(ref => ({
              artifactId,
              targetEntityType: ref.entityType,
              targetEntityId: ref.entityId,
              targetFieldKey: ref.fieldKey,
              isStale: false,
            })),
          });
        }

        return { added: toAdd.length, removedCount: toRemove.length };
      })
    ));
  } catch (error) {
    // The org-scoped not-found is its own failure mode — wrapping it as
    // CMS_170 would make the diagnostic lie about an infra fault.
    if (hasCmsRef(error, 'CMS_123')) throw error;
    const err = cmsError('CMS_170', { artifactId, organizationId, refCount: refs.length, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Outside the wrap: the transaction committed — a failing consumer
  // callback must propagate as the CALLER's error, never as a CMS_170
  // that reads like the refresh failed.
  await callbacks?.logActivity?.('CMS_DEPENDENCIES_REFRESHED',
    `Refreshed dependencies: +${added} -${removedCount} (${refs.length} total)`,
    { artifactId, added, removed: removedCount, total: refs.length }
  );

  return { added, removed: removedCount, total: refs.length };
}

/**
 * Mark all dependencies on a specific entity/field as stale.
 * Called when an entity fact changes.
 */
export async function markDependenciesStale(
  db: unknown,
  entityType: string,
  entityId: string,
  fieldKey?: string,
  callbacks?: CmsMutationCallbacks
): Promise<number> {
  const prisma: PrismaLike = asCmsStorage(db);

  const where: Record<string, unknown> = {
    targetEntityType: entityType,
    targetEntityId: entityId,
    isStale: false,
  };
  if (fieldKey) where.targetFieldKey = fieldKey;

  const result = await prisma.cmsDependency.updateMany({
    where,
    data: { isStale: true },
  });

  if (result.count > 0) {
    await callbacks?.emitEvent?.('cms.dependency_stale', {
      entityType,
      entityId,
      fieldKey,
      affectedCount: result.count,
    });
  }

  return result.count;
}

/**
 * Clear stale flag on dependencies for an artifact (after content is updated).
 */
export async function clearStaleDependencies(
  db: unknown,
  artifactId: string
): Promise<number> {
  const prisma: PrismaLike = asCmsStorage(db);

  const result = await prisma.cmsDependency.updateMany({
    where: { artifactId, isStale: true },
    data: { isStale: false, lastCheckedAt: new Date() },
  });

  return result.count;
}
