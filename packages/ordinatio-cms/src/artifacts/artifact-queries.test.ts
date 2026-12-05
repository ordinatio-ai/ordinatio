// ===========================================
// TESTS: Artifact Queries (Task #23)
// ===========================================
// The read layer: single-artifact lookups (id + org-scoped slug) and the
// filtered list. Pins the getArtifactBySlug key fix — the old lookup used
// a phantom `contentType_slug` compound (the schema unique is
// [contentType, slug, organizationId]) and crashed at runtime the moment
// it gained a caller.
// ===========================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getArtifact, getArtifactBySlug, listArtifacts } from './artifact-queries';

function mockPrisma() {
  return {
    cmsArtifact: {
      findUnique: vi.fn().mockResolvedValue({ id: 'art-1', title: 'Doc' }),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
  };
}

describe('getArtifactBySlug — the phantom-key fix', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('resolves through the REAL 3-part compound key — contentType_slug_organizationId, never the phantom 2-part one', async () => {
    await getArtifactBySlug(prisma, 'org-1', 'ARTICLE', 'hello');
    expect(prisma.cmsArtifact.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          contentType_slug_organizationId: {
            contentType: 'ARTICLE', slug: 'hello', organizationId: 'org-1',
          },
        },
      })
    );
  });

  it('includes only the latest version (take 1, desc)', async () => {
    await getArtifactBySlug(prisma, 'org-1', 'ARTICLE', 'hello');
    expect(prisma.cmsArtifact.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        include: { versions: { orderBy: { version: 'desc' }, take: 1 } },
      })
    );
  });

  it('a cross-org (contentType, slug) is CMS_132 not-found — the compound key IS the org boundary', async () => {
    prisma.cmsArtifact.findUnique.mockResolvedValue(null);
    await expect(getArtifactBySlug(prisma, 'org-1', 'ARTICLE', 'other-orgs-slug')).rejects.toThrow(/^\[CMS_132-/);
  });
});

describe('getArtifact', () => {
  it('throws CMS_131 for a missing id and returns the row when found', async () => {
    const prisma = mockPrisma();
    const found = await getArtifact(prisma, 'art-1');
    expect(found.id).toBe('art-1');
    prisma.cmsArtifact.findUnique.mockResolvedValue(null);
    await expect(getArtifact(prisma, 'nope')).rejects.toThrow(/^\[CMS_131-/);
  });
});

describe('listArtifacts', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('composes every filter into one where — contentType, status, author, tags, search (Rule 16: all five)', async () => {
    await listArtifacts(prisma, {
      contentType: 'ARTICLE', status: 'VERIFIED', authorId: 'u1', tags: ['news'], search: 'hello',
    });
    expect(prisma.cmsArtifact.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          contentType: 'ARTICLE',
          status: 'VERIFIED',
          authorId: 'u1',
          tags: { hasSome: ['news'] },
          OR: [
            { title: { contains: 'hello', mode: 'insensitive' } },
            { summary: { contains: 'hello', mode: 'insensitive' } },
          ],
        },
      })
    );
  });

  it('returns a count()-derived total alongside the capped page (seed-51 shape)', async () => {
    prisma.cmsArtifact.findMany.mockResolvedValue(Array.from({ length: 50 }, (_, i) => ({ id: `a${i}` })));
    prisma.cmsArtifact.count.mockResolvedValue(51);
    const result = await listArtifacts(prisma, { limit: 50 });
    expect(result.items).toHaveLength(50);
    expect(result.total).toBe(51);
  });

  it('a DB failure wraps as CMS_133', async () => {
    prisma.cmsArtifact.findMany.mockRejectedValue(new Error('db down'));
    await expect(listArtifacts(prisma)).rejects.toThrow(/^\[CMS_133-/);
  });
});
