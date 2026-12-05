import { asCmsStorage } from '../storage/as-storage';
// ===========================================
// CMS AGENT — Staleness Monitor
// ===========================================
// Functions for agents to discover stale content,
// prioritize refresh work, and find knowledge gaps.
// ===========================================

interface PrismaLike {
  cmsArtifact: {
    findMany: (args: { where: Record<string, unknown>; orderBy?: Record<string, unknown>; take?: number; include?: Record<string, unknown> }) => Promise<Record<string, unknown>[]>;
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
  };
  cmsDependency: {
    findMany: (args: { where: Record<string, unknown>; include?: Record<string, unknown> }) => Promise<Record<string, unknown>[]>;
  };
  cmsSchemaType: {
    findMany: (args: { where?: Record<string, unknown> }) => Promise<Record<string, unknown>[]>;
  };
}

/**
 * Get stale content that needs agent attention, sorted by urgency.
 */
export async function getStaleContentForAgent(
  db: unknown,
  options?: { limit?: number }
): Promise<Array<{
  id: string;
  title: string;
  contentType: string;
  staleDependencies: number;
  updatedAt: string;
}>> {
  const prisma: PrismaLike = asCmsStorage(db);
  const limit = options?.limit ?? 10;

  const staleArtifacts = await prisma.cmsArtifact.findMany({
    where: { status: 'STALE' },
    orderBy: { updatedAt: 'asc' },
    take: limit,
    include: {
      _count: { select: { dependencies: { where: { isStale: true } } } },
    },
  });

  return (staleArtifacts as Array<Record<string, unknown>>).map(a => ({
    id: a.id as string,
    title: a.title as string,
    contentType: a.contentType as string,
    staleDependencies: ((a._count as Record<string, number>)?.dependencies ?? 0),
    updatedAt: (a.updatedAt as Date).toISOString(),
  }));
}

/**
 * Get content gaps — entity types with no published content.
 * Helps agents identify what content should be created.
 */
export async function getContentGaps(
  db: unknown
): Promise<Array<{
  entityType: string;
  label: string;
  hasContent: boolean;
  publishedCount: number;
}>> {
  const prisma: PrismaLike = asCmsStorage(db);

  const schemaTypes = await prisma.cmsSchemaType.findMany({
    where: { kind: 'entity', isActive: true },
  });

  const results = await Promise.all(
    schemaTypes.map(async (st) => {
      const count = await prisma.cmsArtifact.count({
        where: {
          status: 'VERIFIED',
          tags: { hasSome: [st.slug as string] },
        },
      });
      return {
        entityType: st.slug as string,
        label: st.label as string,
        hasContent: count > 0,
        publishedCount: count,
      };
    })
  );

  // Sort gaps first (no content), then by lowest count
  return results.sort((a, b) => {
    if (a.hasContent !== b.hasContent) return a.hasContent ? 1 : -1;
    return a.publishedCount - b.publishedCount;
  });
}

/**
 * Get a summary of the CMS state for agent context.
 * Designed to be included in agent system prompts.
 */
export async function getAgentContextSummary(db: unknown): Promise<string> {
  const prisma: PrismaLike = asCmsStorage(db);

  const [published, draft, stale, proposed, staleDeps] = await Promise.all([
    prisma.cmsArtifact.count({ where: { status: 'VERIFIED' } }),
    prisma.cmsArtifact.count({ where: { status: 'DRAFT' } }),
    prisma.cmsArtifact.count({ where: { status: 'STALE' } }),
    prisma.cmsArtifact.count({ where: { status: 'PROPOSED' } }),
    prisma.cmsDependency.findMany({ where: { isStale: true } }),
  ]);

  const lines = [
    `CMS Status: ${published} published, ${draft} drafts, ${stale} stale, ${proposed} pending review.`,
  ];

  if (stale > 0) {
    lines.push(`${stale} content items need updating — referenced facts have changed.`);
  }
  if (staleDeps.length > 0) {
    lines.push(`${staleDeps.length} stale fact references across all content.`);
  }
  if (proposed > 0) {
    lines.push(`${proposed} items awaiting human review.`);
  }

  return lines.join(' ');
}
