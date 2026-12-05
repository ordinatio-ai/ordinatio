// ===========================================
// TESTS: Asset Queries (Task #23)
// ===========================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getAsset, listAssets } from './asset-queries';

function mockPrisma() {
  return {
    cmsAsset: {
      findUnique: vi.fn().mockResolvedValue({ id: 'as-1', filename: 'hero.png' }),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
  };
}

describe('asset queries', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('getAsset resolves by id and returns null (not a throw) for a missing asset — the serve route owns the 404', async () => {
    expect(await getAsset(prisma, 'as-1')).toMatchObject({ id: 'as-1' });
    prisma.cmsAsset.findUnique.mockResolvedValue(null);
    expect(await getAsset(prisma, 'nope')).toBeNull();
  });

  it('listAssets composes mimeType-prefix + filename-search filters, newest first, with a count() total (seed-51 shape)', async () => {
    prisma.cmsAsset.findMany.mockResolvedValue(Array.from({ length: 50 }, (_, i) => ({ id: `as${i}` })));
    prisma.cmsAsset.count.mockResolvedValue(51);
    const result = await listAssets(prisma, { mimeType: 'image/', search: 'hero', limit: 50 });
    expect(prisma.cmsAsset.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          mimeType: { startsWith: 'image/' },
          filename: { contains: 'hero', mode: 'insensitive' },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      })
    );
    expect(result.items).toHaveLength(50);
    expect(result.total).toBe(51);
  });
});
