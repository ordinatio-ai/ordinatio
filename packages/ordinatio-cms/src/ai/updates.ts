import { asCmsStorage } from '../storage/as-storage';
// ===========================================
// CMS AI LAYER — Updates Feed
// ===========================================
// /ai/updates — Recent changes to content and
// knowledge. Lets AI systems track what changed.
// ===========================================

interface PrismaLike {
  cmsVerificationEvent: {
    findMany: (args: { where?: Record<string, unknown>; orderBy: Record<string, unknown>; take: number; include?: Record<string, unknown> }) => Promise<Record<string, unknown>[]>;
  };
  cmsArtifact: {
    findMany: (args: { where: Record<string, unknown>; orderBy: Record<string, unknown>; take: number; select?: Record<string, unknown> }) => Promise<Record<string, unknown>[]>;
  };
}

export interface UpdateEntry {
  id: string;
  type: 'published' | 'updated' | 'stale' | 'archived';
  entityType: string;
  entityId: string;
  title: string | null;
  reason: string | null;
  timestamp: string;
}

export interface UpdatesFeed {
  version: string;
  generatedAt: string;
  since: string;
  updates: UpdateEntry[];
}

/**
 * Build updates feed — recent content changes since a given date.
 * Default: last 7 days.
 */
export async function buildUpdatesFeed(
  db: unknown,
  options?: { since?: Date; limit?: number }
): Promise<UpdatesFeed> {
  const prisma: PrismaLike = asCmsStorage(db);
  const since = options?.since ?? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const limit = options?.limit ?? 100;

  // Get recent verification events (these track all state changes)
  const events = await prisma.cmsVerificationEvent.findMany({
    where: {
      createdAt: { gte: since },
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });

  // Map to update entries
  const updates: UpdateEntry[] = events.map(e => {
    const toStatus = e.toStatus as string;
    let type: UpdateEntry['type'] = 'updated';
    if (toStatus === 'VERIFIED') type = 'published';
    else if (toStatus === 'STALE') type = 'stale';
    else if (toStatus === 'DEPRECATED') type = 'archived';

    return {
      id: e.id as string,
      type,
      entityType: e.entityType as string,
      entityId: e.entityId as string,
      title: null, // Would need a join — keep lightweight
      reason: e.reason as string | null,
      timestamp: (e.createdAt as Date).toISOString(),
    };
  });

  return {
    version: '1.0',
    generatedAt: new Date().toISOString(),
    since: since.toISOString(),
    updates,
  };
}
