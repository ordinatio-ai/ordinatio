// ===========================================
// TESTS: Schema Queries (Task #23)
// ===========================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getSchemaType, getSchemaTypeById, listSchemaTypes, getFieldsForType } from './schema-queries';

function mockPrisma() {
  return {
    cmsSchemaType: {
      findUnique: vi.fn().mockResolvedValue({ id: 'st-1', slug: 'product', fields: [{ key: 'name' }] }),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
  };
}

describe('schema queries', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('getSchemaType resolves by slug and throws CMS_106 when missing', async () => {
    const found = await getSchemaType(prisma, 'product');
    expect(found.slug).toBe('product');
    expect(prisma.cmsSchemaType.findUnique).toHaveBeenCalledWith({ where: { slug: 'product' } });
    prisma.cmsSchemaType.findUnique.mockResolvedValue(null);
    await expect(getSchemaType(prisma, 'nope')).rejects.toThrow(/^\[CMS_106-/);
  });

  it('getSchemaTypeById resolves by id and throws CMS_106 when missing', async () => {
    await getSchemaTypeById(prisma, 'st-1');
    expect(prisma.cmsSchemaType.findUnique).toHaveBeenCalledWith({ where: { id: 'st-1' } });
    prisma.cmsSchemaType.findUnique.mockResolvedValue(null);
    await expect(getSchemaTypeById(prisma, 'nope')).rejects.toThrow(/^\[CMS_106-/);
  });

  it('listSchemaTypes composes kind + isActive filters (isActive:false is a REAL filter, not skipped as falsy) with a count() total', async () => {
    prisma.cmsSchemaType.count.mockResolvedValue(9);
    const result = await listSchemaTypes(prisma, { kind: 'entity', isActive: false, limit: 5 });
    expect(prisma.cmsSchemaType.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { kind: 'entity', isActive: false }, take: 5 })
    );
    expect(result.total).toBe(9);
  });

  it('listSchemaTypes wraps a DB failure as CMS_107', async () => {
    prisma.cmsSchemaType.findMany.mockRejectedValue(new Error('db down'));
    await expect(listSchemaTypes(prisma)).rejects.toThrow(/^\[CMS_107-/);
  });

  it('getFieldsForType returns the fields array, and [] for a fieldless type', async () => {
    expect(await getFieldsForType(prisma, 'product')).toEqual([{ key: 'name' }]);
    prisma.cmsSchemaType.findUnique.mockResolvedValue({ id: 'st-2', slug: 'bare', fields: null });
    expect(await getFieldsForType(prisma, 'bare')).toEqual([]);
  });
});
