import { asCmsStorage } from '../storage/as-storage';
// ===========================================
// CMS AI LAYER — Knowledge Pack
// ===========================================
// /ai/knowledge-pack — Structured export of all
// entity knowledge for AI systems to consume.
// ===========================================

interface PrismaLike {
  cmsSchemaType: {
    findMany: (args: { where?: Record<string, unknown>; orderBy?: Record<string, unknown> }) => Promise<Record<string, unknown>[]>;
  };
  cmsArtifact: {
    findMany: (args: { where: Record<string, unknown>; orderBy?: Record<string, unknown>; take?: number; select?: Record<string, unknown> }) => Promise<Record<string, unknown>[]>;
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
  };
}

export interface KnowledgePack {
  version: string;
  generatedAt: string;
  entityTypes: Array<{
    slug: string;
    label: string;
    description: string | null;
    fields: Array<{
      key: string;
      label: string;
      dataType: string;
      required: boolean;
    }>;
  }>;
  contentSummary: {
    totalPublished: number;
    byType: Record<string, number>;
  };
}

/**
 * Build a knowledge pack — structured export of all entity types
 * and content metadata for AI system consumption.
 */
export async function buildKnowledgePack(db: unknown): Promise<KnowledgePack> {
  const prisma: PrismaLike = asCmsStorage(db);

  const schemaTypes = await prisma.cmsSchemaType.findMany({
    where: { isActive: true },
    orderBy: { label: 'asc' },
  });

  const totalPublished = await prisma.cmsArtifact.count({
    where: { status: 'VERIFIED' },
  });

  // Count by content type
  const publishedArtifacts = await prisma.cmsArtifact.findMany({
    where: { status: 'VERIFIED' },
    select: { contentType: true },
  });

  const byType: Record<string, number> = {};
  for (const a of publishedArtifacts) {
    const ct = a.contentType as string;
    byType[ct] = (byType[ct] ?? 0) + 1;
  }

  return {
    version: '1.0',
    generatedAt: new Date().toISOString(),
    entityTypes: schemaTypes.map(st => ({
      slug: st.slug as string,
      label: st.label as string,
      description: st.description as string | null,
      fields: ((typeof st.fields === 'string' ? JSON.parse(st.fields) : st.fields) as Array<Record<string, unknown>>).map(f => ({
        key: f.key as string,
        label: f.label as string,
        dataType: f.dataType as string,
        required: f.required as boolean,
      })),
    })),
    contentSummary: {
      totalPublished,
      byType,
    },
  };
}
