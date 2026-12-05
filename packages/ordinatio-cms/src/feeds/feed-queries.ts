// ===========================================
// CMS FEED QUERIES
// ===========================================
// Fetch published artifacts formatted for feed
// generation. Joins with latest version for body.
// ===========================================

import type { FeedItem } from './feed-generator';
import { asCmsStorage } from '../storage/as-storage';

interface PrismaLike {
  cmsArtifact: {
    findMany: (args: { where: Record<string, unknown>; orderBy: Record<string, unknown>; take: number; include?: Record<string, unknown> }) => Promise<Record<string, unknown>[]>;
  };
}

/**
 * Get published artifacts ready for feed generation.
 * Ordered by publishedAt desc, limited to maxItems.
 */
export async function getFeedItems(
  db: unknown,
  options?: { contentType?: string; maxItems?: number }
): Promise<FeedItem[]> {
  const prisma: PrismaLike = asCmsStorage(db);
  const { contentType, maxItems = 50 } = options ?? {};

  const where: Record<string, unknown> = { status: 'VERIFIED', publishedAt: { not: null } };
  if (contentType) where.contentType = contentType;

  const artifacts = await prisma.cmsArtifact.findMany({
    where,
    orderBy: { publishedAt: 'desc' },
    take: maxItems,
    include: {
      versions: {
        orderBy: { version: 'desc' },
        take: 1,
        select: { bodyHtml: true },
      },
    },
  });

  return artifacts.map(a => ({
    id: a.id as string,
    title: a.title as string,
    slug: a.slug as string,
    contentType: a.contentType as string,
    summary: a.summary as string | null,
    bodyHtml: ((a.versions as Array<{ bodyHtml: string | null }>)?.[0]?.bodyHtml) ?? null,
    authorName: a.authorId as string | null,
    publishedAt: (a.publishedAt as Date).toISOString(),
    updatedAt: (a.updatedAt as Date).toISOString(),
    tags: (a.tags as string[]) ?? [],
  }));
}
