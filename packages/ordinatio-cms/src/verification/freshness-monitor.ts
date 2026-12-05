// ===========================================
// CMS FRESHNESS MONITOR
// ===========================================
// Tracks content freshness by checking if
// referenced entity facts have changed since
// last publish. Marks artifacts stale when
// their dependencies are outdated.
// ===========================================

import { cmsError } from '../errors';
import type { CmsMutationCallbacks } from '../types';
import { asCmsStorage } from '../storage/as-storage';

interface PrismaLike {
  cmsArtifact: {
    findMany: (args: { where: Record<string, unknown>; select?: Record<string, unknown>; include?: Record<string, unknown> }) => Promise<Record<string, unknown>[]>;
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
  };
  cmsDependency: {
    findMany: (args: { where: Record<string, unknown>; include?: Record<string, unknown> }) => Promise<Record<string, unknown>[]>;
    updateMany: (args: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<{ count: number }>;
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
  };
  cmsVerificationEvent: {
    create: (args: { data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
  };
}

/**
 * Result of a freshness check.
 */
export interface FreshnessReport {
  checkedAt: string;
  totalPublished: number;
  totalStale: number;
  newlyStale: number;
  artifacts: Array<{
    id: string;
    title: string;
    staleDependencies: number;
    markedStale: boolean;
  }>;
}

/**
 * Check all published artifacts for stale dependencies.
 * Artifacts with stale deps get transitioned to STALE status.
 * Returns a report of what was found and changed.
 */
export async function checkFreshness(
  db: unknown,
  callbacks?: CmsMutationCallbacks
): Promise<FreshnessReport> {
  const prisma: PrismaLike = asCmsStorage(db);
  const checkedAt = new Date().toISOString();

  // Get all published artifacts that have stale dependencies
  const staleArtifacts = await prisma.cmsDependency.findMany({
    where: { isStale: true },
    include: {
      artifact: {
        select: { id: true, title: true, status: true },
      },
    },
  });

  // Group by artifact
  const byArtifact = new Map<string, { id: string; title: string; status: string; staleCount: number }>();
  for (const dep of staleArtifacts) {
    const artifact = dep.artifact as { id: string; title: string; status: string } | null;
    if (!artifact) continue;
    const existing = byArtifact.get(artifact.id);
    if (existing) {
      existing.staleCount++;
    } else {
      byArtifact.set(artifact.id, {
        id: artifact.id,
        title: artifact.title,
        status: artifact.status,
        staleCount: 1,
      });
    }
  }

  const totalPublished = await prisma.cmsArtifact.count({ where: { status: 'VERIFIED' } });
  let newlyStale = 0;
  const results: FreshnessReport['artifacts'] = [];

  for (const [, artifact] of byArtifact) {
    // Only mark VERIFIED artifacts as stale (don't touch drafts, already-stale, etc.)
    if (artifact.status === 'VERIFIED') {
      await prisma.cmsArtifact.update({
        where: { id: artifact.id },
        data: { status: 'STALE' },
      });

      await prisma.cmsVerificationEvent.create({
        data: {
          entityType: 'artifact',
          entityId: artifact.id,
          fromStatus: 'VERIFIED',
          toStatus: 'STALE',
          reason: `${artifact.staleCount} referenced ${artifact.staleCount === 1 ? 'fact has' : 'facts have'} changed`,
          verifiedBy: 'system:freshness-monitor',
        },
      });

      newlyStale++;
      results.push({ id: artifact.id, title: artifact.title, staleDependencies: artifact.staleCount, markedStale: true });

      await callbacks?.emitEvent?.('cms.content_stale', {
        artifactId: artifact.id,
        title: artifact.title,
        staleDependencies: artifact.staleCount,
      });
    } else {
      results.push({ id: artifact.id, title: artifact.title, staleDependencies: artifact.staleCount, markedStale: false });
    }
  }

  if (newlyStale > 0) {
    await callbacks?.logActivity?.('CMS_FRESHNESS_CHECK',
      `Freshness check: ${newlyStale} content items marked stale`,
      { newlyStale, totalChecked: byArtifact.size }
    );
  }

  return {
    checkedAt,
    totalPublished,
    totalStale: byArtifact.size,
    newlyStale,
    artifacts: results,
  };
}

/**
 * Get content sorted by staleness urgency.
 * Returns stale artifacts ordered by number of stale dependencies (worst first).
 */
export async function getRefreshQueue(
  db: unknown,
  options?: { limit?: number }
): Promise<Array<{ id: string; title: string; status: string; staleDependencies: number }>> {
  const prisma: PrismaLike = asCmsStorage(db);
  const limit = options?.limit ?? 20;

  const staleArtifacts = await prisma.cmsArtifact.findMany({
    where: { status: 'STALE' },
    select: { id: true, title: true, status: true },
    include: {
      _count: { select: { dependencies: { where: { isStale: true } } } },
    },
  });

  // Type assertion for the _count field
  return (staleArtifacts as Array<Record<string, unknown>>)
    .map(a => ({
      id: a.id as string,
      title: a.title as string,
      status: a.status as string,
      staleDependencies: ((a._count as Record<string, number>)?.dependencies ?? 0),
    }))
    .sort((a, b) => b.staleDependencies - a.staleDependencies)
    .slice(0, limit);
}

/**
 * Get overall freshness score (0-100).
 * 100 = all published content is current. 0 = everything is stale.
 */
export async function getFreshnessScore(db: unknown): Promise<number> {
  const prisma: PrismaLike = asCmsStorage(db);

  const [published, stale] = await Promise.all([
    prisma.cmsArtifact.count({ where: { status: 'VERIFIED' } }),
    prisma.cmsArtifact.count({ where: { status: 'STALE' } }),
  ]);

  const total = published + stale;
  if (total === 0) return 100;
  return Math.round((published / total) * 100);
}
