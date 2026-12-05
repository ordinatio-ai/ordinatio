// ===========================================
// CMS ARTIFACT ENGINE — Queries
// ===========================================
// Read operations for content (artifacts).
// ===========================================

import { cmsError } from '../errors';
import type { ListArtifactOptions } from '../types';
import { asCmsStorage } from '../storage/as-storage';

interface PrismaLike {
  cmsArtifact: {
    // The compound key is the REAL generated name for
    // @@unique([contentType, slug, organizationId]) — a 2-part
    // `contentType_slug` key does not exist and threw at runtime
    // (task #23 fix; same typed key as artifact-mutations.ts).
    findUnique: (args: { where: { id?: string; contentType_slug_organizationId?: { contentType: string; slug: string; organizationId: string } }; include?: Record<string, unknown> }) => Promise<Record<string, unknown> | null>;
    findMany: (args: { where?: Record<string, unknown>; orderBy?: Record<string, unknown>; take?: number; skip?: number; include?: Record<string, unknown> }) => Promise<Record<string, unknown>[]>;
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
  };
}

/**
 * Get a single artifact by ID, with its current version.
 */
export async function getArtifact(
  db: unknown,
  id: string
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  const artifact = await prisma.cmsArtifact.findUnique({
    where: { id },
    include: {
      versions: {
        orderBy: { version: 'desc' },
        take: 1,
      },
    },
  });

  if (!artifact) {
    const err = cmsError('CMS_131', { id });
    throw new Error(`[${err.ref}] ${err.description}`);
  }

  return artifact;
}

/**
 * Get a single artifact by content type + slug within one org.
 *
 * Task #23 fix: the lookup used a phantom `contentType_slug` compound key —
 * the schema's unique is @@unique([contentType, slug, organizationId]), so
 * Prisma generates `contentType_slug_organizationId` and the old key threw
 * at runtime the moment this gained a caller. organizationId is REQUIRED
 * (same convention as createArtifact's pre-check on the same unique).
 */
export async function getArtifactBySlug(
  db: unknown,
  organizationId: string,
  contentType: string,
  slug: string
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  const artifact = await prisma.cmsArtifact.findUnique({
    where: { contentType_slug_organizationId: { contentType, slug, organizationId } },
    include: {
      versions: {
        orderBy: { version: 'desc' },
        take: 1,
      },
    },
  });

  if (!artifact) {
    const err = cmsError('CMS_132', { contentType, slug, organizationId });
    throw new Error(`[${err.ref}] ${err.description}`);
  }

  return artifact;
}

/**
 * List artifacts with filters, pagination, and search.
 */
export async function listArtifacts(
  db: unknown,
  options?: ListArtifactOptions
): Promise<{ items: Record<string, unknown>[]; total: number }> {
  const prisma: PrismaLike = asCmsStorage(db);
  const { limit = 50, offset = 0, contentType, status, authorId, tags, search } = options ?? {};

  try {
    const where: Record<string, unknown> = {};
    if (contentType) where.contentType = contentType;
    if (status) where.status = status;
    if (authorId) where.authorId = authorId;
    if (tags && tags.length > 0) where.tags = { hasSome: tags };
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { summary: { contains: search, mode: 'insensitive' } },
      ];
    }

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
    const err = cmsError('CMS_133', { options, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}`);
  }
}
