// ===========================================
// TESTS: Verification Queries (Task #23)
// ===========================================
// The read side of the verification layer: history paging, review queues,
// status filters, badge counts — with count()-derived totals and per-query
// error codes (Rule 16: every exported query enumerated).
// ===========================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getVerificationHistory, getPendingReviews, getContentByStatus,
  getStaleCount, getPendingCount,
} from './verification-queries';

function mockPrisma() {
  return {
    cmsVerificationEvent: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
    cmsArtifact: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
  };
}

describe('verification queries', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('getVerificationHistory: entity-scoped, newest first, paged, with a count()-derived total (seed-51 shape)', async () => {
    prisma.cmsVerificationEvent.findMany.mockResolvedValue(Array.from({ length: 50 }, (_, i) => ({ id: `e${i}` })));
    prisma.cmsVerificationEvent.count.mockResolvedValue(51);
    const result = await getVerificationHistory(prisma, 'artifact', 'art-1', { limit: 50, offset: 0 });
    expect(prisma.cmsVerificationEvent.findMany).toHaveBeenCalledWith({
      where: { entityType: 'artifact', entityId: 'art-1' },
      orderBy: { createdAt: 'desc' },
      take: 50,
      skip: 0,
    });
    expect(result.events).toHaveLength(50);
    expect(result.total).toBe(51);
  });

  it('getVerificationHistory: a DB failure wraps as CMS_219', async () => {
    prisma.cmsVerificationEvent.findMany.mockRejectedValue(new Error('db down'));
    await expect(getVerificationHistory(prisma, 'artifact', 'art-1')).rejects.toThrow(/^\[CMS_219-/);
  });

  it('getPendingReviews: PROPOSED queue with real total — a DB failure wraps as CMS_220', async () => {
    prisma.cmsArtifact.count.mockResolvedValue(3);
    const result = await getPendingReviews(prisma, { limit: 2 });
    expect(prisma.cmsArtifact.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'PROPOSED' }, take: 2 })
    );
    expect(result.total).toBe(3);
    prisma.cmsArtifact.findMany.mockRejectedValue(new Error('db down'));
    await expect(getPendingReviews(prisma)).rejects.toThrow(/^\[CMS_220-/);
  });

  it('getContentByStatus: filters by the given status — a DB failure wraps as CMS_221', async () => {
    await getContentByStatus(prisma, 'STALE');
    expect(prisma.cmsArtifact.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'STALE' } })
    );
    prisma.cmsArtifact.findMany.mockRejectedValue(new Error('db down'));
    await expect(getContentByStatus(prisma, 'STALE')).rejects.toThrow(/^\[CMS_221-/);
  });

  it('badge counts: getStaleCount counts STALE, getPendingCount counts PROPOSED — never each other', async () => {
    prisma.cmsArtifact.count.mockResolvedValueOnce(4).mockResolvedValueOnce(7);
    expect(await getStaleCount(prisma)).toBe(4);
    expect(await getPendingCount(prisma)).toBe(7);
    expect(prisma.cmsArtifact.count).toHaveBeenNthCalledWith(1, { where: { status: 'STALE' } });
    expect(prisma.cmsArtifact.count).toHaveBeenNthCalledWith(2, { where: { status: 'PROPOSED' } });
  });
});
