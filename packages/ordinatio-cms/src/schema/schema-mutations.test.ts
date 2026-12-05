// ===========================================
// TESTS: Schema Mutations — org scoping (CMS-7 sibling S1-016/S2-015)
// ===========================================
// createSchemaType stamps the org onto new rows (slug stays GLOBALLY
// unique — that is the schema truth: CmsSchemaType.slug @unique); the
// id-resolving helpers (update/activate/deactivate) are org-scoped so
// a cross-org id behaves exactly like a nonexistent one.
// ===========================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSchemaType, updateSchemaType, activateSchemaType, deactivateSchemaType } from './schema-mutations';

const ORG = 'org-1';

function mockPrisma() {
  return {
    cmsSchemaType: {
      create: vi.fn().mockResolvedValue({ id: 'st-1', slug: 'product', label: 'Product' }),
      update: vi.fn().mockResolvedValue({ id: 'st-1', slug: 'product', label: 'Product', version: 2 }),
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn().mockResolvedValue({ id: 'st-1', slug: 'product', label: 'Product', version: 1, organizationId: ORG }),
    },
  };
}

const CREATE_INPUT = {
  slug: 'product',
  label: 'Product',
  kind: 'entity' as const,
  fields: [{ key: 'name', label: 'Name', dataType: 'text' as const, required: true }],
};

describe('createSchemaType — org stamping', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('stamps organizationId onto the created row — never the schema default', async () => {
    await createSchemaType(prisma, ORG, CREATE_INPUT);
    expect(prisma.cmsSchemaType.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ organizationId: ORG }) })
    );
  });

  it('keeps the slug-uniqueness check GLOBAL — CmsSchemaType.slug is @unique across orgs', async () => {
    await createSchemaType(prisma, ORG, CREATE_INPUT);
    expect(prisma.cmsSchemaType.findUnique).toHaveBeenCalledWith({ where: { slug: 'product' } });
  });

  it('throws CMS_101 on duplicate slug', async () => {
    prisma.cmsSchemaType.findUnique.mockResolvedValue({ id: 'existing' });
    await expect(createSchemaType(prisma, ORG, CREATE_INPUT)).rejects.toThrow(/^\[CMS_101-/);
    expect(prisma.cmsSchemaType.create).not.toHaveBeenCalled();
  });
});

describe('updateSchemaType — org scoping', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('resolves the row with an org-scoped findFirst and increments version', async () => {
    await updateSchemaType(prisma, ORG, 'st-1', { label: 'Product v2' });
    expect(prisma.cmsSchemaType.findFirst).toHaveBeenCalledWith({
      where: { id: 'st-1', organizationId: ORG },
    });
    expect(prisma.cmsSchemaType.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ label: 'Product v2', version: 2 }) })
    );
  });

  it('a cross-org id is CMS_103 not-found, no write', async () => {
    prisma.cmsSchemaType.findFirst.mockResolvedValue(null);
    await expect(updateSchemaType(prisma, ORG, 'other-orgs-type', { label: 'X' })).rejects.toThrow(/^\[CMS_103-/);
    expect(prisma.cmsSchemaType.update).not.toHaveBeenCalled();
  });
});

describe('activateSchemaType / deactivateSchemaType — org scoping', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('activate resolves org-scoped before writing — a blind bare-id update is the IDOR', async () => {
    await activateSchemaType(prisma, ORG, 'st-1');
    expect(prisma.cmsSchemaType.findFirst).toHaveBeenCalledWith({
      where: { id: 'st-1', organizationId: ORG },
    });
    expect(prisma.cmsSchemaType.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { isActive: true } })
    );
  });

  it('activate on a cross-org id is CMS_103 not-found, no write', async () => {
    prisma.cmsSchemaType.findFirst.mockResolvedValue(null);
    await expect(activateSchemaType(prisma, ORG, 'other-orgs-type')).rejects.toThrow(/^\[CMS_103-/);
    expect(prisma.cmsSchemaType.update).not.toHaveBeenCalled();
  });

  it('deactivate resolves org-scoped before writing', async () => {
    await deactivateSchemaType(prisma, ORG, 'st-1');
    expect(prisma.cmsSchemaType.findFirst).toHaveBeenCalledWith({
      where: { id: 'st-1', organizationId: ORG },
    });
    expect(prisma.cmsSchemaType.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { isActive: false } })
    );
  });

  it('deactivate on a cross-org id is CMS_103 not-found, no write', async () => {
    prisma.cmsSchemaType.findFirst.mockResolvedValue(null);
    await expect(deactivateSchemaType(prisma, ORG, 'other-orgs-type')).rejects.toThrow(/^\[CMS_103-/);
    expect(prisma.cmsSchemaType.update).not.toHaveBeenCalled();
  });
});

describe('catch-wrap branches — infra failures get the right code and ref', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('createSchemaType wraps a failed create as CMS_100', async () => {
    prisma.cmsSchemaType.create.mockRejectedValue(new Error('connection lost'));
    await expect(createSchemaType(prisma, ORG, CREATE_INPUT)).rejects.toThrow(
      /^\[CMS_100-\d{8}T\d{6}\] Failed to create schema type\.: connection lost$/
    );
  });

  it('updateSchemaType wraps a failed update as CMS_102', async () => {
    prisma.cmsSchemaType.update.mockRejectedValue(new Error('connection lost'));
    await expect(updateSchemaType(prisma, ORG, 'st-1', { label: 'X' })).rejects.toThrow(/^\[CMS_102-/);
  });

  it('activateSchemaType wraps a failed update as CMS_104', async () => {
    prisma.cmsSchemaType.update.mockRejectedValue(new Error('connection lost'));
    await expect(activateSchemaType(prisma, ORG, 'st-1')).rejects.toThrow(/^\[CMS_104-/);
  });

  it('deactivateSchemaType wraps a failed update as CMS_105', async () => {
    prisma.cmsSchemaType.update.mockRejectedValue(new Error('connection lost'));
    await expect(deactivateSchemaType(prisma, ORG, 'st-1')).rejects.toThrow(/^\[CMS_105-/);
  });
});
