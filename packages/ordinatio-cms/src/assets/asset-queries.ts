// ===========================================
// CMS ASSET MANAGEMENT — Queries
// ===========================================
// List and retrieve media assets.
// ===========================================

import type { ListOptions } from '../types';
import { asCmsStorage } from '../storage/as-storage';

interface PrismaLike {
  cmsAsset: {
    findUnique: (args: { where: { id: string } }) => Promise<Record<string, unknown> | null>;
    findMany: (args: { where?: Record<string, unknown>; orderBy?: Record<string, unknown>; take?: number; skip?: number }) => Promise<Record<string, unknown>[]>;
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
  };
}

/**
 * Get a single asset by ID.
 */
export async function getAsset(db: unknown, id: string): Promise<Record<string, unknown> | null> {
  const prisma: PrismaLike = asCmsStorage(db);
  return prisma.cmsAsset.findUnique({ where: { id } });
}

/**
 * List assets with optional filters.
 */
export async function listAssets(
  db: unknown,
  options?: ListOptions & { mimeType?: string; search?: string }
): Promise<{ items: Record<string, unknown>[]; total: number }> {
  const prisma: PrismaLike = asCmsStorage(db);
  const { limit = 50, offset = 0, mimeType, search } = options ?? {};

  const where: Record<string, unknown> = {};
  if (mimeType) where.mimeType = { startsWith: mimeType };
  if (search) where.filename = { contains: search, mode: 'insensitive' };

  const [items, total] = await Promise.all([
    prisma.cmsAsset.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset,
    }),
    prisma.cmsAsset.count({ where }),
  ]);

  return { items, total };
}
