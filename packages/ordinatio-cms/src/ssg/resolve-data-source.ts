// ===========================================
// CMS STATIC SITE BUILDER — Data Source Resolution
// ===========================================
// resolveDataSource turns a view slot's dataSource config (artifact,
// artifact_list, schema_type, static) into the data buildPageData renders.
// Split out of ./builder (Task #79/W18C, Rule 1) — the page-assembly path
// (buildPageData/buildSiteIndex/assemblePageData) stays there; the per-slot
// data-source switch lives here. staticConfigToData now lives in its own leaf
// file, ./static-config (moved there in a later Task #79 pass specifically to
// eliminate the builder.ts ↔ resolve-data-source.ts cycle this file's header
// used to defend as "function-scope only, safe" — that defense is no longer
// needed because there is no cycle anymore).
// ===========================================
// DEPENDS ON: ./static-config (staticConfigToData)
// USED BY: ./builder (buildPageData)
// ===========================================

import { staticConfigToData } from './static-config';
import { asCmsStorage } from '../storage/as-storage';

/**
 * The org-pinned where shape every resolveDataSource artifact query must
 * satisfy — used as a type ANNOTATION at the construction sites (checked
 * literal-to-target, so deleting organizationId is a compile error).
 */
type OrgScopedArtifactWhere = { status: 'VERIFIED'; organizationId: string } & Record<string, unknown>;

interface ResolveDataSourcePrisma {
  cmsArtifact: {
    // Same compile pin as builder.ts's PrismaLike: the where MUST carry the
    // published gate and the org scope — deleting organizationId from a
    // resolveDataSource branch is a compile error, not just a test failure.
    findMany: (args: { where: OrgScopedArtifactWhere; orderBy?: Record<string, unknown>; take?: number; include?: Record<string, unknown> }) => Promise<Record<string, unknown>[]>;
  };
  cmsSchemaType: {
    findMany: (args: { where: { slug: string; isActive: true; organizationId: string } }) => Promise<Record<string, unknown>[]>;
  };
}

/**
 * Resolve a data source for a view slot.
 *
 * @param organizationId — REQUIRED (CMS-7). Applied to every branch that
 *   touches the database: an SSG build must never serve one org's content
 *   into another org's site, so the org scope the caller loaded the view
 *   under travels into each artifact/artifact_list/schema_type query.
 */
export async function resolveDataSource(
  db: unknown,
  source: { type: string; config: Record<string, unknown> },
  organizationId: string
): Promise<unknown> {
  const prisma: ResolveDataSourcePrisma = asCmsStorage(db);
  switch (source.type) {
    case 'artifact': {
      const { contentType, slug } = source.config;
      // Editor-authored JSON — validate every field that reaches Prisma,
      // not just limit: a non-string slug/contentType must not kill the
      // build with a raw refless error.
      if (typeof slug === 'string' && slug.length > 0) {
        const where: OrgScopedArtifactWhere = { status: 'VERIFIED', organizationId, slug };
        if (typeof contentType === 'string' && contentType) where.contentType = contentType;
        const artifacts = await prisma.cmsArtifact.findMany({
          where,
          // Deterministic winner: without contentType a per-org slug can
          // match several content types — newest published wins, always.
          // nulls:'last' matters: Postgres DESC is NULLS FIRST, so a legacy
          // VERIFIED row with null publishedAt would otherwise always win.
          orderBy: { publishedAt: { sort: 'desc', nulls: 'last' } },
          take: 1,
          include: { versions: { orderBy: { version: 'desc' }, take: 1 } },
        });
        return artifacts[0] ?? null;
      }
      return null;
    }
    case 'artifact_list': {
      const { contentType, limit, tags } = source.config;
      // Same editor-authored-JSON discipline as the artifact branch: clamp
      // limit; only apply contentType/tags when they are the right shape.
      const take = Math.min(Math.max(1, Math.trunc(Number(limit)) || 10), 100);
      const where: OrgScopedArtifactWhere = { status: 'VERIFIED', organizationId };
      if (typeof contentType === 'string' && contentType) where.contentType = contentType;
      const tagList = Array.isArray(tags) ? tags.filter((t): t is string => typeof t === 'string') : [];
      if (tagList.length > 0) where.tags = { hasSome: tagList };
      return prisma.cmsArtifact.findMany({
        where,
        orderBy: { publishedAt: { sort: 'desc', nulls: 'last' } },
        take,
      });
    }
    case 'schema_type': {
      const { slug } = source.config;
      if (typeof slug !== 'string' || !slug) return null;
      const types = await prisma.cmsSchemaType.findMany({
        where: { slug, isActive: true, organizationId },
      });
      return types[0] ?? null;
    }
    case 'static':
      // Empty page-creation-default config must fall through to props —
      // the shared rule lives in staticConfigToData (see its JSDoc).
      return staticConfigToData(source.config);
    default:
      return null;
  }
}
