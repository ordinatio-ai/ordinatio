// ===========================================
// TESTS: Agent Monitor (Task #23)
// ===========================================
// The agent-facing reads: stale-work queue, content-gap detection, and
// the prompt-context summary line.
// ===========================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getStaleContentForAgent, getContentGaps, getAgentContextSummary } from './agent-monitor';

function mockPrisma() {
  return {
    cmsArtifact: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
    cmsDependency: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    cmsSchemaType: {
      findMany: vi.fn().mockResolvedValue([]),
    },
  };
}

describe('getStaleContentForAgent', () => {
  it('queues STALE content oldest-first with per-artifact stale-dependency counts', async () => {
    const prisma = mockPrisma();
    prisma.cmsArtifact.findMany.mockResolvedValue([
      { id: 'a1', title: 'Old', contentType: 'ARTICLE', updatedAt: new Date('2026-01-01T00:00:00Z'), _count: { dependencies: 3 } },
    ]);
    const queue = await getStaleContentForAgent(prisma, { limit: 5 });
    expect(prisma.cmsArtifact.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'STALE' }, orderBy: { updatedAt: 'asc' }, take: 5 })
    );
    expect(queue[0]).toMatchObject({ id: 'a1', staleDependencies: 3, updatedAt: '2026-01-01T00:00:00.000Z' });
  });
});

describe('getContentGaps', () => {
  it('reports gaps FIRST (no published content tagged with the type slug), then ascending coverage', async () => {
    const prisma = mockPrisma();
    prisma.cmsSchemaType.findMany.mockResolvedValue([
      { slug: 'product', label: 'Products' },
      { slug: 'service', label: 'Services' },
      { slug: 'team_member', label: 'Team' },
    ]);
    prisma.cmsArtifact.count
      .mockResolvedValueOnce(2)  // product
      .mockResolvedValueOnce(0)  // service — the gap
      .mockResolvedValueOnce(1); // team_member
    const gaps = await getContentGaps(prisma);
    expect(gaps.map(g => g.entityType)).toEqual(['service', 'team_member', 'product']);
    expect(gaps[0]).toMatchObject({ hasContent: false, publishedCount: 0 });
    // The coverage probe counts VERIFIED content tagged with the type slug.
    expect(prisma.cmsArtifact.count).toHaveBeenCalledWith({
      where: { status: 'VERIFIED', tags: { hasSome: ['product'] } },
    });
  });
});

describe('getAgentContextSummary', () => {
  it('summarizes real counts and appends the conditional lines only when their counts are non-zero', async () => {
    const prisma = mockPrisma();
    prisma.cmsArtifact.count
      .mockResolvedValueOnce(8)  // published
      .mockResolvedValueOnce(2)  // draft
      .mockResolvedValueOnce(1)  // stale
      .mockResolvedValueOnce(3); // proposed
    prisma.cmsDependency.findMany.mockResolvedValue([{ id: 'd1' }]);
    const summary = await getAgentContextSummary(prisma);
    expect(summary).toContain('8 published, 2 drafts, 1 stale, 3 pending review');
    expect(summary).toContain('1 content items need updating');
    expect(summary).toContain('1 stale fact references');
    expect(summary).toContain('3 items awaiting human review');

    const quiet = mockPrisma();
    const quietSummary = await getAgentContextSummary(quiet);
    expect(quietSummary).toBe('CMS Status: 0 published, 0 drafts, 0 stale, 0 pending review.');
  });
});
