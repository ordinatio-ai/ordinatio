// ===========================================
// CMS VERIFICATION — Queries
// ===========================================
// Read operations for verification history
// and content status.
// ===========================================

import { cmsError } from '../errors';
import type { VerificationStatus, ListOptions } from '../types';
import { asCmsStorage } from '../storage/as-storage';

interface PrismaLike {
  cmsVerificationEvent: {
    findMany: (args: { where: Record<string, unknown>; orderBy?: Record<string, unknown>; take?: number; skip?: number }) => Promise<Record<string, unknown>[]>;
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
  };
  cmsArtifact: {
    findMany: (args: { where: Record<string, unknown>; orderBy?: Record<string, unknown>; take?: number; skip?: number }) => Promise<Record<string, unknown>[]>;
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
  };
}

/**
 * Get verification history for a specific content item.
 */
export async function getVerificationHistory(
  db: unknown,
  entityType: string,
  entityId: string,
  options?: ListOptions
): Promise<{ events: Record<string, unknown>[]; total: number }> {
  const prisma: PrismaLike = asCmsStorage(db);
  const { limit = 50, offset = 0 } = options ?? {};

  try {
    const where = { entityType, entityId };

    const [events, total] = await Promise.all([
      prisma.cmsVerificationEvent.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.cmsVerificationEvent.count({ where }),
    ]);

    return { events, total };
  } catch (error) {
    const err = cmsError('CMS_219', { entityType, entityId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}`);
  }
}

/**
 * Get content items pending review (status = PROPOSED).
 */
export async function getPendingReviews(
  db: unknown,
  options?: ListOptions
): Promise<{ items: Record<string, unknown>[]; total: number }> {
  const prisma: PrismaLike = asCmsStorage(db);
  const { limit = 50, offset = 0 } = options ?? {};

  try {
    const where = { status: 'PROPOSED' as VerificationStatus };

    const [items, total] = await Promise.all([
      prisma.cmsArtifact.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.cmsArtifact.count({ where }),
    ]);

    return { items, total };
  } catch (error) {
    const err = cmsError('CMS_220', { error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}`);
  }
}

/**
 * Get content items by verification status.
 */
export async function getContentByStatus(
  db: unknown,
  status: VerificationStatus,
  options?: ListOptions
): Promise<{ items: Record<string, unknown>[]; total: number }> {
  const prisma: PrismaLike = asCmsStorage(db);
  const { limit = 50, offset = 0 } = options ?? {};

  try {
    const where = { status };

    const [items, total] = await Promise.all([
      prisma.cmsArtifact.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.cmsArtifact.count({ where }),
    ]);

    return { items, total };
  } catch (error) {
    const err = cmsError('CMS_221', { status, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}`);
  }
}

/**
 * Get stale content count (for dashboard badges).
 */
export async function getStaleCount(db: unknown): Promise<number> {
  const prisma: PrismaLike = asCmsStorage(db);
  return prisma.cmsArtifact.count({ where: { status: 'STALE' } });
}

/**
 * Get pending review count (for dashboard badges).
 */
export async function getPendingCount(db: unknown): Promise<number> {
  const prisma: PrismaLike = asCmsStorage(db);
  return prisma.cmsArtifact.count({ where: { status: 'PROPOSED' } });
}
