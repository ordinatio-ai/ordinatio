// ===========================================
// TESTS: Artifact Mutations — org scoping + transactional integrity
// ===========================================
// Every helper takes a REQUIRED organizationId (the Task #1 convention:
// '' is the schema default for legacy/pre-tenant rows only, never "the
// main site"). Row resolution is org-scoped so a bare cuid from another
// org behaves exactly like a nonexistent id.
//
// Mock architecture (Task #16): $transaction hands the callback a
// DISTINCT tx client — an implementation that writes through the db
// client inside a transaction callback fails both the tx assertions and
// the db-level write tripwires. createArtifact's artifact+version-1+
// currentVersionId trio commits atomically; updateArtifact's version
// numbering is max(version)+1 inside the transaction with the
// @@unique([artifactId, version]) race re-run (bounded at 3).
// ===========================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createArtifact, updateArtifact, publishArtifact, archiveArtifact } from './artifact-mutations';

const ORG = 'org-1';

function mockPrisma() {
  const tx = {
    cmsArtifact: {
      create: vi.fn().mockResolvedValue({ id: 'art-1', title: 'Hello', status: 'DRAFT', contentType: 'ARTICLE', slug: 'hello' }),
      update: vi.fn().mockResolvedValue({ id: 'art-1', title: 'Hello', status: 'DRAFT' }),
      findFirst: vi.fn().mockResolvedValue({ id: 'art-1', title: 'Hello', status: 'DRAFT', organizationId: ORG }),
    },
    cmsArtifactVersion: {
      findFirst: vi.fn().mockResolvedValue({ id: 'ver-1', version: 1 }),
      create: vi.fn().mockResolvedValue({ id: 'ver-1', version: 1 }),
    },
  };
  const db = {
    cmsArtifact: {
      // create/update at db level are TRIPWIRES — all writes go through tx.
      create: vi.fn().mockResolvedValue({ id: 'tripwire' }),
      update: vi.fn().mockResolvedValue({ id: 'art-1', title: 'Hello', status: 'VERIFIED' }),
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn().mockResolvedValue({ id: 'art-1', title: 'Hello', status: 'DRAFT', organizationId: ORG }),
    },
    cmsArtifactVersion: {
      create: vi.fn().mockResolvedValue({ id: 'tripwire', version: -1 }),
      count: vi.fn().mockResolvedValue(0),
    },
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    __tx: tx,
  };
  return db;
}

const CREATE_INPUT = {
  contentType: 'ARTICLE' as const,
  title: 'Hello',
  slug: 'hello',
  bodyHtml: '<p>hi</p>',
};

describe('createArtifact — org scoping + transaction', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('stamps organizationId onto the created row — never the schema default', async () => {
    await createArtifact(prisma, ORG, CREATE_INPUT);
    expect(prisma.__tx.cmsArtifact.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ organizationId: ORG }) })
    );
  });

  it('checks slug uniqueness through the real compound key — contentType+slug+organizationId', async () => {
    // Schema truth: @@unique([contentType, slug, organizationId]). A
    // two-part contentType_slug key does not exist on the generated client
    // (the pre-fix code would throw at runtime); slugs are per-org.
    await createArtifact(prisma, ORG, CREATE_INPUT);
    expect(prisma.cmsArtifact.findUnique).toHaveBeenCalledWith({
      where: {
        contentType_slug_organizationId: {
          contentType: 'ARTICLE',
          slug: 'hello',
          organizationId: ORG,
        },
      },
    });
  });

  it('throws CMS_121 when the slug exists within the same org', async () => {
    prisma.cmsArtifact.findUnique.mockResolvedValue({ id: 'existing' });
    await expect(createArtifact(prisma, ORG, CREATE_INPUT)).rejects.toThrow(/^\[CMS_121-/);
    expect(prisma.__tx.cmsArtifact.create).not.toHaveBeenCalled();
  });

  it('maps a P2002 race past the pre-check to CMS_121 — the slug conflict, never the CMS_120 infra wrap', async () => {
    // A concurrent create slips between the findUnique pre-check and the
    // insert; the compound unique fires. The caller (content route) maps
    // CMS_121 to a user-correctable 409 — a CMS_120 here would surface as
    // a generic 500 instead.
    prisma.__tx.cmsArtifact.create.mockRejectedValue(
      Object.assign(new Error('Unique constraint failed'), { code: 'P2002' })
    );
    await expect(createArtifact(prisma, ORG, CREATE_INPUT)).rejects.toThrow(/^\[CMS_121-/);
  });

  it('creates artifact + version 1 + currentVersionId link inside ONE transaction, through the tx client only', async () => {
    await createArtifact(prisma, ORG, CREATE_INPUT);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.__tx.cmsArtifactVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ artifactId: 'art-1', version: 1 }) })
    );
    expect(prisma.__tx.cmsArtifact.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { currentVersionId: 'ver-1' } })
    );
    // Tripwires: no db-level writes.
    expect(prisma.cmsArtifact.create).not.toHaveBeenCalled();
    expect(prisma.cmsArtifactVersion.create).not.toHaveBeenCalled();
  });

  it('failure injection: a failing currentVersionId link rejects the WHOLE create and no callbacks fire', async () => {
    prisma.__tx.cmsArtifact.update.mockRejectedValue(new Error('connection lost'));
    const emitEvent = vi.fn();
    const logActivity = vi.fn();
    await expect(createArtifact(prisma, ORG, CREATE_INPUT, { emitEvent, logActivity })).rejects.toThrow(/^\[CMS_120-/);
    expect(emitEvent).not.toHaveBeenCalled();
    expect(logActivity).not.toHaveBeenCalled();
  });

  it('skips the version write when no body is provided — artifact-only transaction', async () => {
    await createArtifact(prisma, ORG, { contentType: 'ARTICLE', title: 'No body', slug: 'no-body' });
    expect(prisma.__tx.cmsArtifactVersion.create).not.toHaveBeenCalled();
    expect(prisma.__tx.cmsArtifact.update).not.toHaveBeenCalled();
  });

  it('emits events AFTER the transaction commits', async () => {
    const emitEvent = vi.fn();
    await createArtifact(prisma, ORG, CREATE_INPUT, { emitEvent });
    expect(emitEvent).toHaveBeenCalledWith('cms.artifact_created', expect.objectContaining({ id: 'art-1' }));
  });
});

describe('updateArtifact — org scoping + transaction', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('resolves the row with an org-scoped findFirst inside the transaction — never a bare-id lookup', async () => {
    await updateArtifact(prisma, ORG, 'art-1', { title: 'New Title' });
    expect(prisma.__tx.cmsArtifact.findFirst).toHaveBeenCalledWith({
      where: { id: 'art-1', organizationId: ORG },
    });
  });

  it('a cross-org id behaves exactly like a nonexistent id — CMS_123, no write', async () => {
    prisma.__tx.cmsArtifact.findFirst.mockResolvedValue(null);
    await expect(updateArtifact(prisma, ORG, 'other-orgs-artifact', { title: 'X' })).rejects.toThrow(/^\[CMS_123-/);
    expect(prisma.__tx.cmsArtifact.update).not.toHaveBeenCalled();
  });

  it('creates the new version from max(version)+1 read inside the transaction — not count()+1', async () => {
    prisma.__tx.cmsArtifactVersion.findFirst.mockResolvedValue({ id: 'ver-7', version: 7 });
    prisma.__tx.cmsArtifactVersion.create.mockResolvedValue({ id: 'ver-8', version: 8 });
    await updateArtifact(prisma, ORG, 'art-1', { bodyHtml: '<p>v8</p>' });
    expect(prisma.__tx.cmsArtifactVersion.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { artifactId: 'art-1' }, orderBy: { version: 'desc' } })
    );
    expect(prisma.__tx.cmsArtifactVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ version: 8 }) })
    );
    expect(prisma.__tx.cmsArtifact.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ currentVersionId: 'ver-8' }) })
    );
  });

  it('re-runs the transaction on a version-number race (P2002) and commits a distinct number', async () => {
    prisma.__tx.cmsArtifactVersion.findFirst
      .mockResolvedValueOnce({ id: 'ver-1', version: 1 })
      .mockResolvedValueOnce({ id: 'ver-2', version: 2 });
    prisma.__tx.cmsArtifactVersion.create
      .mockRejectedValueOnce(Object.assign(new Error('Unique constraint failed'), { code: 'P2002' }))
      .mockResolvedValueOnce({ id: 'ver-3', version: 3 });
    await updateArtifact(prisma, ORG, 'art-1', { bodyHtml: '<p>race</p>' });
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(prisma.__tx.cmsArtifactVersion.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ version: 3 }) })
    );
  });

  it('gives up after 3 race attempts and wraps as CMS_122 — this copy of the retry has its own exhaustion pin', async () => {
    // withVersionRaceRetry is deliberately mirrored across the two artifact
    // files; each copy's exhaustion contract is pinned in its own suite so
    // they cannot drift silently.
    prisma.__tx.cmsArtifactVersion.create.mockRejectedValue(
      Object.assign(new Error('Unique constraint failed'), { code: 'P2002' })
    );
    await expect(updateArtifact(prisma, ORG, 'art-1', { bodyHtml: 'x' })).rejects.toThrow(/^\[CMS_122-/);
    expect(prisma.$transaction).toHaveBeenCalledTimes(3);
  });

  it('threads the editor id into version attribution when provided — null only when genuinely unknown', async () => {
    await updateArtifact(prisma, ORG, 'art-1', { bodyHtml: '<p>v2</p>', changedBy: 'user-7' });
    expect(prisma.__tx.cmsArtifactVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ changedBy: 'user-7' }) })
    );
    prisma.__tx.cmsArtifactVersion.create.mockClear();
    await updateArtifact(prisma, ORG, 'art-1', { bodyHtml: '<p>v3</p>' });
    expect(prisma.__tx.cmsArtifactVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ changedBy: null }) })
    );
  });

  it('metadata-only updates run in the transaction without touching versions', async () => {
    await updateArtifact(prisma, ORG, 'art-1', { title: 'Renamed' });
    expect(prisma.__tx.cmsArtifactVersion.create).not.toHaveBeenCalled();
    expect(prisma.__tx.cmsArtifact.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ title: 'Renamed' }) })
    );
  });

  it('failure injection: a failing artifact update after the version write rejects everything — no partial version state, no events', async () => {
    prisma.__tx.cmsArtifact.update.mockRejectedValue(new Error('connection lost'));
    const emitEvent = vi.fn();
    await expect(
      updateArtifact(prisma, ORG, 'art-1', { bodyHtml: '<p>v2</p>' }, { emitEvent })
    ).rejects.toThrow(/^\[CMS_122-/);
    expect(emitEvent).not.toHaveBeenCalled();
  });
});

describe('publishArtifact — org scoping + transaction', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => {
    prisma = mockPrisma();
    prisma.__tx.cmsArtifact.update.mockResolvedValue({ id: 'art-1', title: 'Hello', status: 'VERIFIED' });
  });

  it('resolves the row org-scoped INSIDE the transaction and publishes through the tx client', async () => {
    await publishArtifact(prisma, ORG, 'art-1', 'user-1');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.__tx.cmsArtifact.findFirst).toHaveBeenCalledWith({
      where: { id: 'art-1', organizationId: ORG },
    });
    expect(prisma.__tx.cmsArtifact.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'VERIFIED' }) })
    );
    // Tripwire: the check-then-write pair never touches the db client.
    expect(prisma.cmsArtifact.update).not.toHaveBeenCalled();
  });

  it('a cross-org id is CMS_123 not-found, no write', async () => {
    prisma.__tx.cmsArtifact.findFirst.mockResolvedValue(null);
    await expect(publishArtifact(prisma, ORG, 'other-orgs-artifact', 'user-1')).rejects.toThrow(/^\[CMS_123-/);
    expect(prisma.__tx.cmsArtifact.update).not.toHaveBeenCalled();
  });

  it('refuses to publish DEPRECATED content with its own code (CMS_126) — the deliberate refusal, not the CMS_124 infra wrap', async () => {
    prisma.__tx.cmsArtifact.findFirst.mockResolvedValue({ id: 'art-1', status: 'DEPRECATED', organizationId: ORG });
    await expect(publishArtifact(prisma, ORG, 'art-1', 'user-1')).rejects.toThrow(
      /^\[CMS_126-\d{8}T\d{6}\] Cannot publish deprecated content\.$/
    );
    expect(prisma.__tx.cmsArtifact.update).not.toHaveBeenCalled();
  });
});

describe('catch-wrap branches — infra failures get the right code and ref', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('createArtifact wraps a failed create as CMS_120 (non-P2002)', async () => {
    prisma.__tx.cmsArtifact.create.mockRejectedValue(new Error('connection lost'));
    await expect(createArtifact(prisma, ORG, CREATE_INPUT)).rejects.toThrow(
      /^\[CMS_120-\d{8}T\d{6}\] Failed to create content\.: connection lost$/
    );
  });

  it('updateArtifact wraps a failed update as CMS_122', async () => {
    prisma.__tx.cmsArtifact.update.mockRejectedValue(new Error('connection lost'));
    await expect(updateArtifact(prisma, ORG, 'art-1', { title: 'X' })).rejects.toThrow(/^\[CMS_122-/);
  });

  it('publishArtifact wraps a failed update as CMS_124 (the rewrap, distinct from the refusal)', async () => {
    prisma.__tx.cmsArtifact.update.mockRejectedValue(new Error('connection lost'));
    await expect(publishArtifact(prisma, ORG, 'art-1', 'user-1')).rejects.toThrow(
      /^\[CMS_124-\d{8}T\d{6}\] Failed to publish content\.: connection lost$/
    );
  });

  it('archiveArtifact wraps a failed update as CMS_125', async () => {
    prisma.__tx.cmsArtifact.update.mockRejectedValue(new Error('connection lost'));
    await expect(archiveArtifact(prisma, ORG, 'art-1')).rejects.toThrow(/^\[CMS_125-/);
  });
});

describe('archiveArtifact — org scoping + transaction', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('resolves the row org-scoped INSIDE the transaction and archives through the tx client', async () => {
    await archiveArtifact(prisma, ORG, 'art-1');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.__tx.cmsArtifact.findFirst).toHaveBeenCalledWith({
      where: { id: 'art-1', organizationId: ORG },
    });
    expect(prisma.__tx.cmsArtifact.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'DEPRECATED' } })
    );
    expect(prisma.cmsArtifact.update).not.toHaveBeenCalled();
  });

  it('a cross-org id is CMS_123 not-found, no write', async () => {
    prisma.__tx.cmsArtifact.findFirst.mockResolvedValue(null);
    await expect(archiveArtifact(prisma, ORG, 'other-orgs-artifact')).rejects.toThrow(/^\[CMS_123-/);
    expect(prisma.__tx.cmsArtifact.update).not.toHaveBeenCalled();
  });
});
