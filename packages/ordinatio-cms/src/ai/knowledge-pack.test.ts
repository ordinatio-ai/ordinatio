// ===========================================
// TESTS: AI Knowledge Pack (Task #23)
// ===========================================

import { describe, it, expect, vi } from 'vitest';
import { buildKnowledgePack } from './knowledge-pack';

function mockPrisma(opts: { schemaTypes?: Record<string, unknown>[]; published?: Record<string, unknown>[] } = {}) {
  return {
    cmsSchemaType: {
      findMany: vi.fn().mockResolvedValue(opts.schemaTypes ?? []),
    },
    cmsArtifact: {
      findMany: vi.fn().mockResolvedValue(opts.published ?? []),
      count: vi.fn().mockResolvedValue((opts.published ?? []).length),
    },
  };
}

describe('buildKnowledgePack', () => {
  it('exports ACTIVE schema types with their parsed fields — string-stored fields JSON is decoded', async () => {
    const prisma = mockPrisma({
      schemaTypes: [{
        slug: 'product', label: 'Products', description: 'Things we sell',
        fields: JSON.stringify([{ key: 'name', label: 'Name', dataType: 'text', required: true, extra: 'dropped' }]),
      }],
    });
    const pack = await buildKnowledgePack(prisma);
    expect(prisma.cmsSchemaType.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true } })
    );
    expect(pack.entityTypes).toEqual([{
      slug: 'product', label: 'Products', description: 'Things we sell',
      fields: [{ key: 'name', label: 'Name', dataType: 'text', required: true }],
    }]);
  });

  it('summarizes published content with a count() total and a real by-type breakdown', async () => {
    const prisma = mockPrisma({
      published: [
        { contentType: 'ARTICLE' }, { contentType: 'ARTICLE' }, { contentType: 'FAQ' },
      ],
    });
    const pack = await buildKnowledgePack(prisma);
    expect(pack.contentSummary).toEqual({
      totalPublished: 3,
      byType: { ARTICLE: 2, FAQ: 1 },
    });
    expect(prisma.cmsArtifact.count).toHaveBeenCalledWith({ where: { status: 'VERIFIED' } });
  });

  it('carries the pack version and a generatedAt timestamp', async () => {
    const pack = await buildKnowledgePack(mockPrisma());
    expect(pack.version).toBe('1.0');
    expect(new Date(pack.generatedAt).getTime()).not.toBeNaN();
  });
});
