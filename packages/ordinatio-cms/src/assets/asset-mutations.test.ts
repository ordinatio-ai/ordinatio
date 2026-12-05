// ===========================================
// TESTS: Asset Mutations — org scoping (CMS-7 sibling S1-016/S2-015)
// ===========================================
// createAsset stamps the org onto new rows; updateAssetMetadata and
// deleteAsset resolve org-scoped so a cross-org asset id behaves
// exactly like a nonexistent one (update: not-found error; delete:
// the same silent no-op as a missing id).
// ===========================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createAsset, updateAssetMetadata, deleteAsset } from './asset-mutations';

const ORG = 'org-1';

function mockPrisma() {
  return {
    cmsAsset: {
      create: vi.fn().mockResolvedValue({ id: 'asset-1', filename: 'hero.jpg' }),
      update: vi.fn().mockResolvedValue({ id: 'asset-1', filename: 'hero.jpg', altText: 'Hero' }),
      delete: vi.fn().mockResolvedValue({ id: 'asset-1' }),
      findFirst: vi.fn().mockResolvedValue({ id: 'asset-1', filename: 'hero.jpg', organizationId: ORG }),
    },
  };
}

const CREATE_INPUT = {
  filename: 'hero.jpg',
  mimeType: 'image/jpeg',
  size: 1024,
  storageUrl: 'https://blob.example/hero.jpg',
};

describe('createAsset — org stamping', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('stamps organizationId onto the created row — never the schema default', async () => {
    await createAsset(prisma, ORG, CREATE_INPUT);
    expect(prisma.cmsAsset.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ organizationId: ORG }) })
    );
  });

  it('emits the created event with the asset id', async () => {
    const emitEvent = vi.fn();
    await createAsset(prisma, ORG, CREATE_INPUT, { emitEvent });
    expect(emitEvent).toHaveBeenCalledWith('cms.asset_created', expect.objectContaining({ id: 'asset-1' }));
  });

  it('rejects invalid input (Zod) as CMS_161 before any write', async () => {
    await expect(createAsset(prisma, ORG, { ...CREATE_INPUT, size: -1 })).rejects.toThrow(/^\[CMS_161-/);
    expect(prisma.cmsAsset.create).not.toHaveBeenCalled();
  });

  it('a failing consumer callback AFTER the committed write propagates raw — never as a CMS_161 write-failure', async () => {
    const emitEvent = vi.fn().mockRejectedValue(new Error('webhook down'));
    await expect(createAsset(prisma, ORG, CREATE_INPUT, { emitEvent })).rejects.toThrow(/^webhook down$/);
    expect(prisma.cmsAsset.create).toHaveBeenCalled(); // the write DID commit
  });

  it('wraps a failed create as CMS_161 — never a raw refless error', async () => {
    prisma.cmsAsset.create.mockRejectedValue(new Error('connection lost'));
    await expect(createAsset(prisma, ORG, CREATE_INPUT)).rejects.toThrow(
      /^\[CMS_161-\d{8}T\d{6}\] Failed to register asset\.: connection lost$/
    );
  });
});

describe('updateAssetMetadata — org scoping', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('resolves the row with an org-scoped findFirst before writing', async () => {
    await updateAssetMetadata(prisma, ORG, 'asset-1', { altText: 'Hero' });
    expect(prisma.cmsAsset.findFirst).toHaveBeenCalledWith({
      where: { id: 'asset-1', organizationId: ORG },
    });
    expect(prisma.cmsAsset.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { altText: 'Hero' } })
    );
  });

  it('emits the updated event — the callbacks contract is live, not decorative', async () => {
    const emitEvent = vi.fn();
    await updateAssetMetadata(prisma, ORG, 'asset-1', { altText: 'Hero' }, { emitEvent });
    expect(emitEvent).toHaveBeenCalledWith('cms.asset_updated', expect.objectContaining({ id: 'asset-1' }));
  });

  it('rejects invalid update input (Zod) as CMS_162 before any write — same invariants as create', async () => {
    await expect(updateAssetMetadata(prisma, ORG, 'asset-1', { filename: '' })).rejects.toThrow(/^\[CMS_162-/);
    expect(prisma.cmsAsset.update).not.toHaveBeenCalled();
  });

  it('wraps a failed update as CMS_162', async () => {
    prisma.cmsAsset.update.mockRejectedValue(new Error('connection lost'));
    await expect(updateAssetMetadata(prisma, ORG, 'asset-1', { altText: 'X' })).rejects.toThrow(
      /^\[CMS_162-\d{8}T\d{6}\] Failed to update asset metadata\.: connection lost$/
    );
  });

  it('a cross-org id throws CMS_160 not-found with a ref, no write', async () => {
    prisma.cmsAsset.findFirst.mockResolvedValue(null);
    await expect(updateAssetMetadata(prisma, ORG, 'other-orgs-asset', { altText: 'X' })).rejects.toThrow(
      /^\[CMS_160-\d{8}T\d{6}\] Asset not found under the caller organization\.$/
    );
    expect(prisma.cmsAsset.update).not.toHaveBeenCalled();
  });
});

describe('deleteAsset — org scoping', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('resolves the row with an org-scoped findFirst before deleting', async () => {
    const emitEvent = vi.fn();
    await deleteAsset(prisma, ORG, 'asset-1', { emitEvent });
    expect(prisma.cmsAsset.findFirst).toHaveBeenCalledWith({
      where: { id: 'asset-1', organizationId: ORG },
    });
    expect(prisma.cmsAsset.delete).toHaveBeenCalledWith({ where: { id: 'asset-1' } });
    expect(emitEvent).toHaveBeenCalledWith('cms.asset_deleted', expect.objectContaining({ id: 'asset-1' }));
  });

  it('a cross-org id is the same silent no-op as a missing id — delete never called', async () => {
    prisma.cmsAsset.findFirst.mockResolvedValue(null);
    const emitEvent = vi.fn();
    await deleteAsset(prisma, ORG, 'other-orgs-asset', { emitEvent });
    expect(prisma.cmsAsset.delete).not.toHaveBeenCalled();
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('wraps a failed delete as CMS_163', async () => {
    prisma.cmsAsset.delete.mockRejectedValue(new Error('connection lost'));
    await expect(deleteAsset(prisma, ORG, 'asset-1')).rejects.toThrow(
      /^\[CMS_163-\d{8}T\d{6}\] Failed to delete asset\.: connection lost$/
    );
  });
});
