// ===========================================
// TESTS: Freshness Monitor (Task #23)
// ===========================================
// The cron-driven staleness sweep: which artifacts flip VERIFIED → STALE,
// what the audit trail records, and what the report claims. Only VERIFIED
// artifacts may be flipped — drafts and already-stale content are
// reported, never written.
// ===========================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { checkFreshness, getRefreshQueue, getFreshnessScore } from './freshness-monitor';

function dep(artifact: { id: string; title: string; status: string } | null) {
  return { id: `dep-${Math.random()}`, isStale: true, artifact };
}

function mockPrisma() {
  return {
    cmsArtifact: {
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue({}),
      count: vi.fn().mockResolvedValue(0),
    },
    cmsDependency: {
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn(),
      count: vi.fn().mockResolvedValue(0),
    },
    cmsVerificationEvent: {
      create: vi.fn().mockResolvedValue({}),
    },
  };
}

describe('checkFreshness', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('flips ONLY VERIFIED artifacts to STALE; drafts/already-stale are reported unwritten', async () => {
    prisma.cmsDependency.findMany.mockResolvedValue([
      dep({ id: 'a1', title: 'Published', status: 'VERIFIED' }),
      dep({ id: 'a2', title: 'Draft', status: 'DRAFT' }),
      dep({ id: 'a3', title: 'Already Stale', status: 'STALE' }),
    ]);
    const report = await checkFreshness(prisma);
    expect(prisma.cmsArtifact.update).toHaveBeenCalledTimes(1);
    expect(prisma.cmsArtifact.update).toHaveBeenCalledWith({
      where: { id: 'a1' }, data: { status: 'STALE' },
    });
    expect(report.newlyStale).toBe(1);
    expect(report.artifacts).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'a1', markedStale: true }),
      expect.objectContaining({ id: 'a2', markedStale: false }),
      expect.objectContaining({ id: 'a3', markedStale: false }),
    ]));
  });

  it('groups multiple stale deps per artifact — ONE flip, the audit reason carries the real count', async () => {
    prisma.cmsDependency.findMany.mockResolvedValue([
      dep({ id: 'a1', title: 'Doc', status: 'VERIFIED' }),
      dep({ id: 'a1', title: 'Doc', status: 'VERIFIED' }),
    ]);
    const report = await checkFreshness(prisma);
    expect(prisma.cmsArtifact.update).toHaveBeenCalledTimes(1);
    expect(prisma.cmsVerificationEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        entityId: 'a1',
        fromStatus: 'VERIFIED',
        toStatus: 'STALE',
        reason: '2 referenced facts have changed',
        verifiedBy: 'system:freshness-monitor',
      }),
    });
    expect(report.artifacts[0].staleDependencies).toBe(2);
  });

  it('a dependency whose artifact was deleted (null relation) is skipped, not a crash', async () => {
    prisma.cmsDependency.findMany.mockResolvedValue([dep(null)]);
    const report = await checkFreshness(prisma);
    expect(report.totalStale).toBe(0);
    expect(prisma.cmsArtifact.update).not.toHaveBeenCalled();
  });

  it('emits one event per flipped artifact and one activity summary only when something flipped', async () => {
    const emitEvent = vi.fn();
    const logActivity = vi.fn();
    prisma.cmsDependency.findMany.mockResolvedValue([
      dep({ id: 'a1', title: 'Doc', status: 'VERIFIED' }),
    ]);
    await checkFreshness(prisma, { emitEvent, logActivity });
    expect(emitEvent).toHaveBeenCalledWith('cms.content_stale', expect.objectContaining({ artifactId: 'a1' }));
    expect(logActivity).toHaveBeenCalledTimes(1);

    const quiet = mockPrisma();
    const logActivity2 = vi.fn();
    await checkFreshness(quiet, { logActivity: logActivity2 });
    expect(logActivity2).not.toHaveBeenCalled();
  });
});

describe('getRefreshQueue', () => {
  it('orders worst-first by stale-dependency count and honors the limit', async () => {
    const prisma = mockPrisma();
    prisma.cmsArtifact.findMany.mockResolvedValue([
      { id: 'a1', title: 'One', status: 'STALE', _count: { dependencies: 1 } },
      { id: 'a3', title: 'Three', status: 'STALE', _count: { dependencies: 3 } },
      { id: 'a2', title: 'Two', status: 'STALE', _count: { dependencies: 2 } },
    ]);
    const queue = await getRefreshQueue(prisma, { limit: 2 });
    expect(queue.map(q => q.id)).toEqual(['a3', 'a2']);
    expect(queue[0].staleDependencies).toBe(3);
  });
});

describe('getFreshnessScore', () => {
  it('is published/(published+stale) rounded — 8 published, 2 stale → 80; empty → 100', async () => {
    const prisma = mockPrisma();
    prisma.cmsArtifact.count.mockResolvedValueOnce(8).mockResolvedValueOnce(2);
    expect(await getFreshnessScore(prisma)).toBe(80);
    const empty = mockPrisma();
    expect(await getFreshnessScore(empty)).toBe(100);
  });
});
