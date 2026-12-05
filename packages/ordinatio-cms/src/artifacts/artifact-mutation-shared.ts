// ===========================================
// CMS ARTIFACT ENGINE — Mutation shared types/helpers
// ===========================================
// ModelClient/PrismaLike typing and the version-race retry helper shared by
// ./artifact-create-update.ts and ./artifact-publish-archive.ts (split out
// of artifact-mutations.ts, Task #79/W18C, Rule 1).
// ===========================================

export interface ModelClient {
  cmsArtifact: {
    create: (args: { data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
    // Row resolution is ALWAYS org-scoped (CMS-7 sibling S1-016/S2-015) —
    // the exact where shape is pinned so a bare-id lookup cannot compile.
    findFirst: (args: { where: { id: string; organizationId: string } }) => Promise<Record<string, unknown> | null>;
  };
  cmsArtifactVersion: {
    create: (args: { data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
    findFirst: (args: { where: Record<string, unknown>; orderBy?: Record<string, unknown> }) => Promise<Record<string, unknown> | null>;
  };
}

export interface PrismaLike extends ModelClient {
  cmsArtifact: ModelClient['cmsArtifact'] & {
    // Exactly the schema's compound key — CmsArtifact is
    // @@unique([contentType, slug, organizationId]), so a two-part
    // contentType_slug lookup is not just wrong at runtime (the generated
    // client has no such key): reverting the where-clause is a compile
    // error here.
    findUnique: (args: { where: { contentType_slug_organizationId: { contentType: string; slug: string; organizationId: string } } }) => Promise<Record<string, unknown> | null>;
  };
  // Multi-write flows (artifact + version 1 + currentVersionId; update +
  // new version) commit atomically — the callback gets a tx-scoped client.
  $transaction: <T>(fn: (tx: ModelClient) => Promise<T>) => Promise<T>;
}

export function isP2002(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'P2002';
}

/**
 * Bounded re-run for the version-number race — see artifact-versions.ts
 * for the full rationale (mirrored: the wave's file-ownership boundary
 * forbids a new shared module; unify when the artifacts layer unfreezes).
 */
export async function withVersionRaceRetry<T>(run: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (!isP2002(error)) throw error;
      lastError = error;
    }
  }
  throw lastError;
}
