// ===========================================
// TESTS: Dependency Mutations — transactional refresh (Task #16)
// ===========================================
// refreshDependencies is a read → deleteMany → create-loop flow: unwrapped,
// a mid-loop failure leaves the dependency graph half-refreshed (some old
// rows deleted, some new rows missing) with no signal. It now runs inside
// ONE $transaction through a distinct tx client, wraps infra failures as
// CMS_170, and fires logActivity only after commit.
// ===========================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { refreshDependencies, markDependenciesStale, clearStaleDependencies } from './dependency-mutations';

function mockPrisma() {
  const tx = {
    cmsArtifact: {
      // Task #32: the owning artifact is resolved ORG-SCOPED inside the
      // transaction before any dependency rows are touched.
      findFirst: vi.fn().mockResolvedValue({ id: 'art-1', organizationId: 'org-1' }),
    },
    cmsDependency: {
      findMany: vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  };
  const db = {
    cmsDependency: {
      // db-level write fns are TRIPWIRES for refreshDependencies; updateMany
      // stays legitimate for the stale-flag helpers (single-statement ops).
      createMany: vi.fn().mockResolvedValue({ count: -1 }),
      deleteMany: vi.fn().mockResolvedValue({ count: -1 }),
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    __tx: tx,
  };
  return db;
}

// Content with two entity references in the scanner's real
// {{entityType.entityId.fieldKey}} format (fieldKey optional).
const CONTENT_TWO_REFS = 'See {{client.c1.name}} and {{order.o1}}.';

describe('refreshDependencies — transactional', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('runs read + delete + createMany entirely inside one transaction through the tx client', async () => {
    prisma.__tx.cmsDependency.findMany.mockResolvedValue([
      { id: 'dep-old', targetEntityType: 'client', targetEntityId: 'gone', targetFieldKey: null },
    ]);
    const result = await refreshDependencies(prisma, 'org-1', 'art-1', CONTENT_TWO_REFS);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.__tx.cmsDependency.findMany).toHaveBeenCalledWith({ where: { artifactId: 'art-1' } });
    expect(prisma.__tx.cmsDependency.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['dep-old'] } },
    });
    expect(prisma.__tx.cmsDependency.createMany).toHaveBeenCalledWith({
      data: [
        { artifactId: 'art-1', targetEntityType: 'client', targetEntityId: 'c1', targetFieldKey: 'name', isStale: false },
        { artifactId: 'art-1', targetEntityType: 'order', targetEntityId: 'o1', targetFieldKey: null, isStale: false },
      ],
    });
    expect(result).toEqual({ added: 2, removed: 1, total: 2 });
    // Tripwires: nothing through the db-level client.
    expect(prisma.cmsDependency.findMany).not.toHaveBeenCalled();
    expect(prisma.cmsDependency.deleteMany).not.toHaveBeenCalled();
    expect(prisma.cmsDependency.createMany).not.toHaveBeenCalled();
  });

  it('a cross-org artifactId is CMS_123 not-found, resolved IN-TX — no dependency rows touched (task #32 org threading)', async () => {
    prisma.__tx.cmsArtifact.findFirst.mockResolvedValue(null);
    await expect(
      refreshDependencies(prisma, 'org-1', 'other-orgs-artifact', CONTENT_TWO_REFS)
    ).rejects.toThrow(/^\[CMS_123-/);
    expect(prisma.__tx.cmsArtifact.findFirst).toHaveBeenCalledWith({
      where: { id: 'other-orgs-artifact', organizationId: 'org-1' },
    });
    expect(prisma.__tx.cmsDependency.findMany).not.toHaveBeenCalled();
    expect(prisma.__tx.cmsDependency.deleteMany).not.toHaveBeenCalled();
    expect(prisma.__tx.cmsDependency.createMany).not.toHaveBeenCalled();
  });

  it('keeps already-registered references — no delete, no duplicate create', async () => {
    prisma.__tx.cmsDependency.findMany.mockResolvedValue([
      { id: 'dep-1', targetEntityType: 'client', targetEntityId: 'c1', targetFieldKey: 'name' },
    ]);
    const result = await refreshDependencies(prisma, 'org-1', 'art-1', CONTENT_TWO_REFS);
    expect(prisma.__tx.cmsDependency.deleteMany).not.toHaveBeenCalled();
    expect(prisma.__tx.cmsDependency.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ targetEntityType: 'order', targetEntityId: 'o1' })],
    });
    expect(result).toEqual({ added: 1, removed: 0, total: 2 });
  });

  it('self-heals duplicate rows (the NULL-fieldKey race artifact): keeps the first per key, deletes the rest', async () => {
    // Postgres treats NULLs as distinct in the compound unique, so a
    // concurrent double-insert of a no-field ref can land twice — the next
    // refresh must sweep the extra row.
    prisma.__tx.cmsDependency.findMany.mockResolvedValue([
      { id: 'dep-a', targetEntityType: 'order', targetEntityId: 'o1', targetFieldKey: null },
      { id: 'dep-b', targetEntityType: 'order', targetEntityId: 'o1', targetFieldKey: null },
      { id: 'dep-c', targetEntityType: 'client', targetEntityId: 'c1', targetFieldKey: 'name' },
    ]);
    const result = await refreshDependencies(prisma, 'org-1', 'art-1', CONTENT_TWO_REFS);
    expect(prisma.__tx.cmsDependency.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['dep-b'] } },
    });
    expect(prisma.__tx.cmsDependency.createMany).not.toHaveBeenCalled();
    expect(result).toEqual({ added: 0, removed: 1, total: 2 });
  });

  it('re-runs the transaction when a concurrent refresh loses the unique race (P2002), bounded at 3', async () => {
    prisma.__tx.cmsDependency.createMany
      .mockRejectedValueOnce(Object.assign(new Error('Unique constraint failed'), { code: 'P2002' }))
      .mockResolvedValueOnce({ count: 2 });
    const result = await refreshDependencies(prisma, 'org-1', 'art-1', CONTENT_TWO_REFS);
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(result.added).toBe(2);
  });

  it('gives up after 3 P2002 attempts and wraps as CMS_170 — no infinite retry', async () => {
    prisma.__tx.cmsDependency.createMany.mockRejectedValue(
      Object.assign(new Error('Unique constraint failed'), { code: 'P2002' })
    );
    await expect(refreshDependencies(prisma, 'org-1', 'art-1', CONTENT_TWO_REFS)).rejects.toThrow(/^\[CMS_170-/);
    expect(prisma.$transaction).toHaveBeenCalledTimes(3);
  });

  it('failure injection: a createMany failure rejects the WHOLE refresh as CMS_170 and no activity is logged', async () => {
    prisma.__tx.cmsDependency.createMany.mockRejectedValueOnce(new Error('connection lost'));
    const logActivity = vi.fn();
    await expect(
      refreshDependencies(prisma, 'org-1', 'art-1', CONTENT_TWO_REFS, { logActivity })
    ).rejects.toThrow(/^\[CMS_170-\d{8}T\d{6}\] .*: connection lost$/);
    expect(logActivity).not.toHaveBeenCalled();
  });

  it('logs activity AFTER the transaction commits, with the true counts', async () => {
    const logActivity = vi.fn();
    await refreshDependencies(prisma, 'org-1', 'art-1', CONTENT_TWO_REFS, { logActivity });
    expect(logActivity).toHaveBeenCalledWith(
      'CMS_DEPENDENCIES_REFRESHED',
      expect.stringContaining('+2'),
      expect.objectContaining({ artifactId: 'art-1', added: 2, removed: 0, total: 2 })
    );
  });

  it('a failing consumer callback propagates raw — never rewrapped as CMS_170', async () => {
    const logActivity = vi.fn().mockRejectedValue(new Error('feed down'));
    await expect(refreshDependencies(prisma, 'org-1', 'art-1', CONTENT_TWO_REFS, { logActivity })).rejects.toThrow('feed down');
  });
});

describe('markDependenciesStale — single-statement, no transaction needed', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('flips isStale on matching dependencies and emits the event with the affected count', async () => {
    prisma.cmsDependency.updateMany.mockResolvedValue({ count: 3 });
    const emitEvent = vi.fn();
    const count = await markDependenciesStale(prisma, 'client', 'c1', 'name', { emitEvent });
    expect(prisma.cmsDependency.updateMany).toHaveBeenCalledWith({
      where: { targetEntityType: 'client', targetEntityId: 'c1', targetFieldKey: 'name', isStale: false },
      data: { isStale: true },
    });
    expect(count).toBe(3);
    expect(emitEvent).toHaveBeenCalledWith('cms.dependency_stale', expect.objectContaining({ affectedCount: 3 }));
  });

  it('emits nothing when no rows matched', async () => {
    prisma.cmsDependency.updateMany.mockResolvedValue({ count: 0 });
    const emitEvent = vi.fn();
    await markDependenciesStale(prisma, 'client', 'c1', undefined, { emitEvent });
    expect(emitEvent).not.toHaveBeenCalled();
  });
});

describe('clearStaleDependencies', () => {
  it('clears the stale flag and stamps lastCheckedAt', async () => {
    const prisma = mockPrisma();
    prisma.cmsDependency.updateMany.mockResolvedValue({ count: 2 });
    const count = await clearStaleDependencies(prisma, 'art-1');
    expect(prisma.cmsDependency.updateMany).toHaveBeenCalledWith({
      where: { artifactId: 'art-1', isStale: true },
      data: expect.objectContaining({ isStale: false }),
    });
    expect(count).toBe(2);
  });
});
