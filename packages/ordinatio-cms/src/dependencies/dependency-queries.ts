// ===========================================
// CMS DEPENDENCY TRACKER — Queries
// ===========================================
// Find what content uses what facts, and
// perform impact analysis for fact changes.
// ===========================================

import { cmsError } from '../errors';
import type { ListOptions } from '../types';
import { asCmsStorage } from '../storage/as-storage';

interface PrismaLike {
  cmsDependency: {
    findMany: (args: { where: Record<string, unknown>; include?: Record<string, unknown>; orderBy?: Record<string, unknown>; take?: number; skip?: number }) => Promise<Record<string, unknown>[]>;
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
  };
}

/**
 * Get all artifacts that depend on a specific entity (or entity field).
 * Used for "Where is this fact used?" panel in entity detail view.
 */
export async function getDependents(
  db: unknown,
  entityType: string,
  entityId: string,
  fieldKey?: string
): Promise<Record<string, unknown>[]> {
  const prisma: PrismaLike = asCmsStorage(db);

  const where: Record<string, unknown> = {
    targetEntityType: entityType,
    targetEntityId: entityId,
  };
  if (fieldKey) where.targetFieldKey = fieldKey;

  return prisma.cmsDependency.findMany({
    where,
    include: {
      artifact: {
        select: { id: true, title: true, contentType: true, status: true, slug: true },
      },
    },
  });
}

/**
 * Get all entity references for an artifact.
 * Used for "Referenced Facts" panel in content editor.
 */
export async function getArtifactDependencies(
  db: unknown,
  artifactId: string
): Promise<Record<string, unknown>[]> {
  const prisma: PrismaLike = asCmsStorage(db);

  return prisma.cmsDependency.findMany({
    where: { artifactId },
    orderBy: { targetEntityType: 'asc' },
  });
}

/**
 * Get all stale dependencies across all artifacts.
 * Used for the Health dashboard and Review Queue.
 */
export async function getStaleDependencies(
  db: unknown,
  options?: ListOptions
): Promise<{ items: Record<string, unknown>[]; total: number }> {
  const prisma: PrismaLike = asCmsStorage(db);
  const { limit = 50, offset = 0 } = options ?? {};

  const where = { isStale: true };

  const [items, total] = await Promise.all([
    prisma.cmsDependency.findMany({
      where,
      include: {
        artifact: {
          select: { id: true, title: true, contentType: true, status: true },
        },
      },
      take: limit,
      skip: offset,
    }),
    prisma.cmsDependency.count({ where }),
  ]);

  return { items, total };
}

/**
 * Impact analysis: what would be affected if an entity field changes?
 * Returns count of affected artifacts grouped by content type.
 */
export async function getImpactAnalysis(
  db: unknown,
  entityType: string,
  entityId: string,
  fieldKey?: string
): Promise<{ totalArtifacts: number; dependents: Record<string, unknown>[] }> {
  const dependents = await getDependents(db, entityType, entityId, fieldKey);
  return {
    totalArtifacts: dependents.length,
    dependents,
  };
}

/**
 * Get stale dependency count (for dashboard badges).
 */
export async function getStaleDependencyCount(db: unknown): Promise<number> {
  const prisma: PrismaLike = asCmsStorage(db);
  return prisma.cmsDependency.count({ where: { isStale: true } });
}
