// ===========================================
// TESTS: Artifact Versions — org scoping + transactional integrity
// ===========================================
// CmsArtifactVersion has no organizationId column of its own — scope
// travels through the parent artifact, so every helper resolves the
// artifact org-scoped BEFORE touching version rows. A cross-org
// artifactId behaves exactly like a nonexistent one.
//
// Mock architecture (Task #16): $transaction hands the callback a
// DISTINCT tx client (never the db object) — an implementation that
// writes through the db client inside a transaction callback fails both
// the tx-client assertions and the db-level write tripwires. Version
// numbers are max(version)+1 read INSIDE the transaction; the
// @@unique([artifactId, version]) constraint backstops the concurrent
// race and the losing transaction is re-run (bounded at 3).
// ===========================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createVersion, getVersions, getVersion, rollbackToVersion } from './artifact-versions';

const ORG = 'org-1';

function mockPrisma() {
  // DISTINCT transaction client — all createVersion writes go through THIS.
  const tx = {
    cmsArtifact: {
      findFirst: vi.fn().mockResolvedValue({ id: 'art-1', status: 'DRAFT', organizationId: ORG }),
      update: vi.fn().mockResolvedValue({ id: 'art-1' }),
    },
    cmsArtifactVersion: {
      // The latest-version read for atomic numbering (orderBy version desc).
      findFirst: vi.fn().mockResolvedValue({ id: 'ver-1', version: 1 }),
      create: vi.fn().mockResolvedValue({ id: 'ver-2', version: 2 }),
    },
  };
  const db = {
    cmsArtifact: {
      // db-level reads are legitimate for the read-only helpers and the
      // rollback pre-checks; update is a TRIPWIRE — createVersion must
      // never write outside the transaction.
      findFirst: vi.fn().mockResolvedValue({ id: 'art-1', status: 'DRAFT', organizationId: ORG }),
      update: vi.fn().mockResolvedValue({ id: 'art-1' }),
    },
    cmsArtifactVersion: {
      create: vi.fn().mockResolvedValue({ id: 'ver-tripwire', version: -1 }),
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue({ id: 'ver-1', version: 1, bodyHtml: '<p>old</p>', bodyJson: null }),
      count: vi.fn().mockResolvedValue(1),
    },
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    __tx: tx,
  };
  return db;
}

describe('createVersion — org scoping + transaction', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('resolves the parent artifact org-scoped INSIDE the transaction and writes through the tx client only', async () => {
    await createVersion(prisma, ORG, 'art-1', { bodyHtml: '<p>v2</p>' });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.__tx.cmsArtifact.findFirst).toHaveBeenCalledWith({
      where: { id: 'art-1', organizationId: ORG },
    });
    expect(prisma.__tx.cmsArtifactVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ artifactId: 'art-1', version: 2 }) })
    );
    expect(prisma.__tx.cmsArtifact.update).toHaveBeenCalledWith({
      where: { id: 'art-1' },
      data: { currentVersionId: 'ver-2' },
    });
    // Tripwires: nothing written through the db-level client.
    expect(prisma.cmsArtifactVersion.create).not.toHaveBeenCalled();
    expect(prisma.cmsArtifact.update).not.toHaveBeenCalled();
  });

  it('assigns max(version)+1 from an orderBy-desc read inside the transaction — not count()+1', async () => {
    // History with a gap: 3 rows but max version 7 — count()+1 would mint
    // a colliding "4"; max+1 must mint 8.
    prisma.__tx.cmsArtifactVersion.findFirst.mockResolvedValue({ id: 'ver-7', version: 7 });
    prisma.__tx.cmsArtifactVersion.create.mockResolvedValue({ id: 'ver-8', version: 8 });
    await createVersion(prisma, ORG, 'art-1', { bodyHtml: '<p>v8</p>' });
    expect(prisma.__tx.cmsArtifactVersion.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { artifactId: 'art-1' }, orderBy: { version: 'desc' } })
    );
    expect(prisma.__tx.cmsArtifactVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ version: 8 }) })
    );
  });

  it('starts at version 1 when the artifact has no versions yet', async () => {
    prisma.__tx.cmsArtifactVersion.findFirst.mockResolvedValue(null);
    prisma.__tx.cmsArtifactVersion.create.mockResolvedValue({ id: 'ver-1', version: 1 });
    await createVersion(prisma, ORG, 'art-1', { bodyHtml: '<p>v1</p>' });
    expect(prisma.__tx.cmsArtifactVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ version: 1 }) })
    );
  });

  it('re-runs the whole transaction when a concurrent create loses the version race (P2002) — distinct numbers', async () => {
    // Attempt 1 reads max=1, creates version 2 → P2002 (a concurrent
    // transaction committed version 2 first). Attempt 2 re-reads max=2
    // (the winner's committed row) and succeeds with version 3.
    prisma.__tx.cmsArtifactVersion.findFirst
      .mockResolvedValueOnce({ id: 'ver-1', version: 1 })
      .mockResolvedValueOnce({ id: 'ver-2', version: 2 });
    prisma.__tx.cmsArtifactVersion.create
      .mockRejectedValueOnce(Object.assign(new Error('Unique constraint failed'), { code: 'P2002' }))
      .mockResolvedValueOnce({ id: 'ver-3', version: 3 });
    const result = await createVersion(prisma, ORG, 'art-1', { bodyHtml: '<p>race</p>' });
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(result.version).toBe(3);
    expect(prisma.__tx.cmsArtifactVersion.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ version: 3 }) })
    );
  });

  it('gives up after 3 race attempts and wraps as CMS_150 — no infinite retry', async () => {
    prisma.__tx.cmsArtifactVersion.create.mockRejectedValue(
      Object.assign(new Error('Unique constraint failed'), { code: 'P2002' })
    );
    await expect(createVersion(prisma, ORG, 'art-1', { bodyHtml: 'x' })).rejects.toThrow(/^\[CMS_150-/);
    expect(prisma.$transaction).toHaveBeenCalledTimes(3);
  });

  it('refuseStatuses: refuses IN-TX with CMS_156 when the artifact status is on the refuse list — no version written', async () => {
    prisma.__tx.cmsArtifact.findFirst.mockResolvedValue({ id: 'art-1', status: 'DEPRECATED', organizationId: ORG });
    await expect(
      createVersion(prisma, ORG, 'art-1', { bodyHtml: 'x' }, undefined, { refuseStatuses: ['DEPRECATED'] })
    ).rejects.toThrow(/^\[CMS_156-/);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.__tx.cmsArtifactVersion.create).not.toHaveBeenCalled();
    expect(prisma.__tx.cmsArtifact.update).not.toHaveBeenCalled();
  });

  it('refuseStatuses: a status NOT on the refuse list writes normally', async () => {
    prisma.__tx.cmsArtifact.findFirst.mockResolvedValue({ id: 'art-1', status: 'VERIFIED', organizationId: ORG });
    const result = await createVersion(prisma, ORG, 'art-1', { bodyHtml: 'x' }, undefined, { refuseStatuses: ['DEPRECATED'] });
    expect(result.version).toBe(2);
  });

  it('a cross-org artifactId is CMS_155 not-found, no version written, no retry', async () => {
    prisma.__tx.cmsArtifact.findFirst.mockResolvedValue(null);
    await expect(createVersion(prisma, ORG, 'other-orgs-artifact', { bodyHtml: 'x' })).rejects.toThrow(
      /^\[CMS_155-\d{8}T\d{6}\] Content not found under the caller organization for a version operation\.$/
    );
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.__tx.cmsArtifactVersion.create).not.toHaveBeenCalled();
  });

  it('failure injection: a failing currentVersionId update rejects the WHOLE transaction and no event fires', async () => {
    // Rollback itself is Prisma's interactive-transaction contract; the
    // unit level proves the failure propagates out of $transaction (so
    // Prisma rolls back) and no committed-state callback runs afterward.
    prisma.__tx.cmsArtifact.update.mockRejectedValue(new Error('connection lost'));
    const emitEvent = vi.fn();
    await expect(
      createVersion(prisma, ORG, 'art-1', { bodyHtml: 'x' }, { emitEvent })
    ).rejects.toThrow(/^\[CMS_150-/);
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('emits the version-created event AFTER the transaction commits, outside the wrap', async () => {
    const emitEvent = vi.fn();
    await createVersion(prisma, ORG, 'art-1', { bodyHtml: '<p>v2</p>', changeNote: 'edit' }, { emitEvent });
    expect(emitEvent).toHaveBeenCalledWith('cms.artifact_version_created', {
      artifactId: 'art-1',
      version: 2,
      changeNote: 'edit',
    });
  });

  it('a failing consumer callback propagates raw — never rewrapped as CMS_150', async () => {
    const emitEvent = vi.fn().mockRejectedValue(new Error('bus down'));
    await expect(createVersion(prisma, ORG, 'art-1', { bodyHtml: 'x' }, { emitEvent })).rejects.toThrow('bus down');
  });
});

describe('getVersions — org scoping', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('returns versions only after the parent artifact resolves under the org', async () => {
    prisma.cmsArtifactVersion.findMany.mockResolvedValue([{ id: 'ver-1', version: 1 }]);
    const result = await getVersions(prisma, ORG, 'art-1');
    expect(prisma.cmsArtifact.findFirst).toHaveBeenCalledWith({
      where: { id: 'art-1', organizationId: ORG },
    });
    expect(result.versions).toHaveLength(1);
    expect(result.total).toBe(1);
  });

  it('a cross-org artifactId returns the same empty result as a nonexistent one — no version leak', async () => {
    prisma.cmsArtifact.findFirst.mockResolvedValue(null);
    const result = await getVersions(prisma, ORG, 'other-orgs-artifact');
    expect(result).toEqual({ versions: [], total: 0 });
    expect(prisma.cmsArtifactVersion.findMany).not.toHaveBeenCalled();
  });
});

describe('getVersion — org scoping', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('returns the version when the parent artifact resolves under the org', async () => {
    const version = await getVersion(prisma, ORG, 'art-1', 1);
    expect(prisma.cmsArtifact.findFirst).toHaveBeenCalledWith({
      where: { id: 'art-1', organizationId: ORG },
    });
    expect(version.version).toBe(1);
  });

  it('a cross-org artifactId is CMS_152 not-found — indistinguishable from a missing version', async () => {
    prisma.cmsArtifact.findFirst.mockResolvedValue(null);
    await expect(getVersion(prisma, ORG, 'other-orgs-artifact', 1)).rejects.toThrow(/^\[CMS_152-/);
    expect(prisma.cmsArtifactVersion.findFirst).not.toHaveBeenCalled();
  });

  it('a missing version number on an owned artifact is CMS_152 too — the version-null branch, not the artifact-null one', async () => {
    prisma.cmsArtifactVersion.findFirst.mockResolvedValue(null);
    await expect(getVersion(prisma, ORG, 'art-1', 99)).rejects.toThrow(
      /^\[CMS_152-\d{8}T\d{6}\] Content version not found\.$/
    );
  });
});

describe('rollbackToVersion — org scoping', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('resolves the artifact org-scoped and appends a new version from the old content via the transactional createVersion', async () => {
    prisma.__tx.cmsArtifactVersion.findFirst.mockResolvedValue({ id: 'ver-1', version: 1 });
    prisma.__tx.cmsArtifactVersion.create.mockResolvedValue({ id: 'ver-2', version: 2 });
    const newVersion = await rollbackToVersion(prisma, ORG, 'art-1', 1);
    expect(prisma.cmsArtifact.findFirst).toHaveBeenCalledWith({
      where: { id: 'art-1', organizationId: ORG },
    });
    // Rollback never mutates history — it appends through the tx client.
    expect(prisma.__tx.cmsArtifactVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          bodyHtml: '<p>old</p>',
          changeNote: 'Rolled back to version 1',
        }),
      })
    );
    expect(newVersion.version).toBe(2);
  });

  it('a cross-org artifactId is CMS_155 not-found, nothing written', async () => {
    prisma.cmsArtifact.findFirst.mockResolvedValue(null);
    await expect(rollbackToVersion(prisma, ORG, 'other-orgs-artifact', 1)).rejects.toThrow(/^\[CMS_155-/);
    expect(prisma.__tx.cmsArtifactVersion.create).not.toHaveBeenCalled();
  });

  it('refuses rollback on DEPRECATED content with its own code (CMS_156) — the deliberate refusal, not the infra wrap', async () => {
    prisma.cmsArtifact.findFirst.mockResolvedValue({ id: 'art-1', status: 'DEPRECATED', organizationId: ORG });
    prisma.__tx.cmsArtifact.findFirst.mockResolvedValue({ id: 'art-1', status: 'DEPRECATED', organizationId: ORG });
    // W6A generalized CMS_156 from "Cannot rollback deprecated content" to the
    // shared refuseStatuses precondition (rollbackToVersion is one caller of it).
    // The ref format is unchanged; the prose now describes the general refusal.
    await expect(rollbackToVersion(prisma, ORG, 'art-1', 1)).rejects.toThrow(
      /^\[CMS_156-\d{8}T\d{6}\] A version write was refused because the artifact is in a refused status/
    );
    expect(prisma.__tx.cmsArtifactVersion.create).not.toHaveBeenCalled();
  });

  it('a missing target version is CMS_152', async () => {
    prisma.cmsArtifactVersion.findFirst.mockResolvedValue(null);
    await expect(rollbackToVersion(prisma, ORG, 'art-1', 99)).rejects.toThrow(/^\[CMS_152-/);
  });

  it('the DEPRECATED refusal fires from the IN-TX read — a concurrent deprecation between the pre-read and the write transaction still refuses (the W2A check-then-act residual)', async () => {
    // db-level pre-read sees DRAFT; by the time the write transaction reads
    // the artifact it is DEPRECATED — the old outside-the-tx check passed
    // this race and rolled back deprecated content anyway.
    prisma.cmsArtifact.findFirst.mockResolvedValue({ id: 'art-1', status: 'DRAFT', organizationId: ORG });
    prisma.__tx.cmsArtifact.findFirst.mockResolvedValue({ id: 'art-1', status: 'DEPRECATED', organizationId: ORG });
    await expect(rollbackToVersion(prisma, ORG, 'art-1', 1)).rejects.toThrow(/^\[CMS_156-/);
    expect(prisma.__tx.cmsArtifactVersion.create).not.toHaveBeenCalled();
  });

  it('rolls back a bodyJson-only version (null bodyHtml) — DB nulls must not hit the create schema as null literals', async () => {
    // CreateVersionSchema's optional fields reject null; a bodyJson-only
    // old version previously killed the rollback as a misleading CMS_150.
    prisma.cmsArtifactVersion.findFirst.mockResolvedValue({
      id: 'ver-1', version: 1, bodyHtml: null, bodyJson: { blocks: [1] },
    });
    prisma.__tx.cmsArtifactVersion.findFirst.mockResolvedValue({ id: 'ver-2', version: 2 });
    prisma.__tx.cmsArtifactVersion.create.mockResolvedValue({ id: 'ver-3', version: 3 });
    const result = await rollbackToVersion(prisma, ORG, 'art-1', 1);
    expect(result.version).toBe(3);
    expect(prisma.__tx.cmsArtifactVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ bodyHtml: null, bodyJson: { blocks: [1] } }),
      })
    );
  });

  it('a CMS_155 from the delegated createVersion passes through unwrapped (artifact vanishes between lookups)', async () => {
    // rollback resolves the artifact on the db client, then createVersion
    // re-resolves it inside its transaction — if the row is gone by the
    // second lookup, the CMS_155 ref must reach the caller intact, never
    // buried inside a CMS_153 rewrap.
    prisma.__tx.cmsArtifact.findFirst.mockResolvedValue(null);
    await expect(rollbackToVersion(prisma, ORG, 'art-1', 1)).rejects.toThrow(/^\[CMS_155-/);
  });
});

describe('catch-wrap branches — infra failures get the right code and ref', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('createVersion wraps a failed version write as CMS_150', async () => {
    prisma.__tx.cmsArtifactVersion.create.mockRejectedValue(new Error('connection lost'));
    await expect(createVersion(prisma, ORG, 'art-1', { bodyHtml: 'x' })).rejects.toThrow(
      /^\[CMS_150-\d{8}T\d{6}\] Failed to create content version\.: connection lost$/
    );
  });

  it('getVersions wraps a failed list as CMS_151 and keeps the underlying message', async () => {
    prisma.cmsArtifactVersion.findMany.mockRejectedValue(new Error('connection lost'));
    await expect(getVersions(prisma, ORG, 'art-1')).rejects.toThrow(
      /^\[CMS_151-\d{8}T\d{6}\] Failed to list content versions\.: connection lost$/
    );
  });

  it('rollbackToVersion wraps its own infra failure (old-version lookup) as CMS_153', async () => {
    prisma.cmsArtifactVersion.findFirst.mockRejectedValue(new Error('connection lost'));
    await expect(rollbackToVersion(prisma, ORG, 'art-1', 1)).rejects.toThrow(
      /^\[CMS_153-\d{8}T\d{6}\] Failed to rollback to version\.: connection lost$/
    );
  });

  it('a CMS_150 wrap from the delegated createVersion passes through rollback intact — never re-buried as CMS_153', async () => {
    prisma.__tx.cmsArtifactVersion.create.mockRejectedValue(new Error('connection lost'));
    await expect(rollbackToVersion(prisma, ORG, 'art-1', 1)).rejects.toThrow(
      /^\[CMS_150-\d{8}T\d{6}\] Failed to create content version\.: connection lost$/
    );
  });

  it('getVersion wraps an infra failure as CMS_154 — never a raw refless error', async () => {
    prisma.cmsArtifact.findFirst.mockRejectedValue(new Error('connection lost'));
    await expect(getVersion(prisma, ORG, 'art-1', 1)).rejects.toThrow(
      /^\[CMS_154-\d{8}T\d{6}\] Failed to fetch content version\.: connection lost$/
    );
  });
});
