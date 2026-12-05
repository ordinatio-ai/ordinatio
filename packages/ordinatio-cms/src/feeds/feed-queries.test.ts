// ===========================================
// TESTS: Feed Queries (Task #23)
// ===========================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getFeedItems } from './feed-queries';

function artifactRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'a1',
    title: 'Hello',
    slug: 'hello',
    contentType: 'ARTICLE',
    summary: 'A summary',
    versions: [{ bodyHtml: '<p>hi</p>' }],
    authorId: 'u1',
    publishedAt: new Date('2026-07-01T00:00:00Z'),
    updatedAt: new Date('2026-07-02T00:00:00Z'),
    tags: ['news'],
    ...overrides,
  };
}

function mockPrisma(rows: Record<string, unknown>[] = [artifactRow()]) {
  return { cmsArtifact: { findMany: vi.fn().mockResolvedValue(rows) } };
}

describe('getFeedItems', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('selects only VERIFIED artifacts WITH a publishedAt, newest first, joined to the latest version body', async () => {
    await getFeedItems(prisma);
    expect(prisma.cmsArtifact.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'VERIFIED', publishedAt: { not: null } },
        orderBy: { publishedAt: 'desc' },
        take: 50,
        include: { versions: { orderBy: { version: 'desc' }, take: 1, select: { bodyHtml: true } } },
      })
    );
  });

  it('honors the contentType filter and maxItems cap', async () => {
    await getFeedItems(prisma, { contentType: 'FAQ', maxItems: 10 });
    expect(prisma.cmsArtifact.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ contentType: 'FAQ' }),
        take: 10,
      })
    );
  });

  it('maps rows to the FeedItem shape — versionless artifacts get a null body, tags default to []', async () => {
    prisma = mockPrisma([artifactRow({ versions: [], tags: undefined })]);
    const [item] = await getFeedItems(prisma);
    expect(item).toMatchObject({
      id: 'a1',
      slug: 'hello',
      bodyHtml: null,
      tags: [],
      publishedAt: '2026-07-01T00:00:00.000Z',
      updatedAt: '2026-07-02T00:00:00.000Z',
    });
  });
});
