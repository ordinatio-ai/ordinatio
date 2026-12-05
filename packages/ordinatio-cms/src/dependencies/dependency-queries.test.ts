// ===========================================
// TESTS: Dependency Queries (Task #23)
// ===========================================
// "Where is this used" reads: dependents by target, an artifact's own
// references, the stale sweep list, impact analysis, badge count.
// ===========================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getDependents, getArtifactDependencies, getStaleDependencies,
  getImpactAnalysis, getStaleDependencyCount,
} from './dependency-queries';

function mockPrisma() {
  return {
    cmsDependency: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
  };
}

describe('dependency queries', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('getDependents targets (entityType, entityId) and narrows by fieldKey ONLY when given', async () => {
    await getDependents(prisma, 'product', 'p1');
    expect(prisma.cmsDependency.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { targetEntityType: 'product', targetEntityId: 'p1' } })
    );
    await getDependents(prisma, 'product', 'p1', 'price');
    expect(prisma.cmsDependency.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { targetEntityType: 'product', targetEntityId: 'p1', targetFieldKey: 'price' },
      })
    );
  });

  it('getArtifactDependencies lists one artifact\'s references ordered by entity type', async () => {
    await getArtifactDependencies(prisma, 'art-1');
    expect(prisma.cmsDependency.findMany).toHaveBeenCalledWith({
      where: { artifactId: 'art-1' },
      orderBy: { targetEntityType: 'asc' },
    });
  });

  it('getStaleDependencies pages the isStale sweep with a count() total (seed-51 shape)', async () => {
    prisma.cmsDependency.findMany.mockResolvedValue(Array.from({ length: 50 }, (_, i) => ({ id: `d${i}` })));
    prisma.cmsDependency.count.mockResolvedValue(51);
    const result = await getStaleDependencies(prisma, { limit: 50 });
    expect(prisma.cmsDependency.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isStale: true }, take: 50, skip: 0 })
    );
    expect(result.items).toHaveLength(50);
    expect(result.total).toBe(51);
  });

  it('getImpactAnalysis reports the dependent count for the exact target', async () => {
    prisma.cmsDependency.findMany.mockResolvedValue([{ id: 'd1' }, { id: 'd2' }]);
    const impact = await getImpactAnalysis(prisma, 'product', 'p1', 'price');
    expect(impact.totalArtifacts).toBe(2);
    expect(impact.dependents).toHaveLength(2);
  });

  it('getStaleDependencyCount counts isStale only', async () => {
    prisma.cmsDependency.count.mockResolvedValue(4);
    expect(await getStaleDependencyCount(prisma)).toBe(4);
    expect(prisma.cmsDependency.count).toHaveBeenCalledWith({ where: { isStale: true } });
  });
});
