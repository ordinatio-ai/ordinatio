// ===========================================
// TESTS: Agent Proposals — org scoping + transactional integrity (Task #32)
// ===========================================
// Agent proposals were the LAST count()+1 version-minting instance in the
// package, an unwrapped triple write (version + artifact update + event),
// and an org-unscoped findUnique — an agent could propose an update onto
// ANOTHER org's artifact by cuid, and proposed artifacts landed in the
// ""-org bucket (the module's documented regrowth fragile area).
//
// Mock architecture: W2A's distinct-tx-client + db-level tripwire pattern.
// ===========================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { proposeNewContent, proposeContentUpdate } from './agent-proposals';

const ORG = 'org-1';
const AGENT = { agentRole: 'seo-writer', reason: 'Fresh keyword data' };

function mockPrisma() {
  const tx = {
    cmsArtifact: {
      create: vi.fn().mockResolvedValue({ id: 'art-new', title: 'New' }),
      findFirst: vi.fn().mockResolvedValue({ id: 'art-1', title: 'Existing', status: 'VERIFIED', metadata: {}, organizationId: ORG }),
      update: vi.fn().mockResolvedValue({ id: 'art-1' }),
    },
    cmsArtifactVersion: {
      findFirst: vi.fn().mockResolvedValue({ id: 'ver-1', version: 1 }),
      create: vi.fn().mockResolvedValue({ id: 'ver-2', version: 2 }),
    },
    cmsVerificationEvent: {
      create: vi.fn().mockResolvedValue({ id: 'evt-1' }),
    },
  };
  const db = {
    // db-level writes are TRIPWIRES — every proposal write goes through tx.
    cmsArtifact: {
      create: vi.fn().mockResolvedValue({ id: 'tripwire' }),
      findUnique: vi.fn().mockResolvedValue({ id: 'tripwire' }),
      findFirst: vi.fn().mockResolvedValue({ id: 'tripwire' }),
      update: vi.fn().mockResolvedValue({ id: 'tripwire' }),
    },
    cmsArtifactVersion: {
      create: vi.fn().mockResolvedValue({ id: 'tripwire' }),
      count: vi.fn().mockResolvedValue(-1),
    },
    cmsVerificationEvent: {
      create: vi.fn().mockResolvedValue({ id: 'tripwire' }),
    },
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    __tx: tx,
  };
  return db;
}

describe('proposeNewContent — org stamping + transaction', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('stamps organizationId on the artifact AND the verification event — proposals never land in the ""-org bucket', async () => {
    await proposeNewContent(prisma, ORG, {
      contentType: 'ARTICLE', title: 'New', slug: 'new', bodyHtml: '<p>hi</p>', agent: AGENT,
    });
    expect(prisma.__tx.cmsArtifact.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ organizationId: ORG, status: 'PROPOSED' }) })
    );
    expect(prisma.__tx.cmsVerificationEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ organizationId: ORG, toStatus: 'PROPOSED' }) })
    );
  });

  it('writes artifact + version 1 + event in ONE transaction through the tx client only', async () => {
    await proposeNewContent(prisma, ORG, {
      contentType: 'ARTICLE', title: 'New', slug: 'new', bodyHtml: '<p>hi</p>', agent: AGENT,
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.__tx.cmsArtifactVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ artifactId: 'art-new', version: 1 }) })
    );
    // Tripwires: nothing through the db-level client.
    expect(prisma.cmsArtifact.create).not.toHaveBeenCalled();
    expect(prisma.cmsArtifactVersion.create).not.toHaveBeenCalled();
    expect(prisma.cmsVerificationEvent.create).not.toHaveBeenCalled();
  });

  it('skips the version write when no bodyHtml is given, but still records the event', async () => {
    await proposeNewContent(prisma, ORG, {
      contentType: 'ARTICLE', title: 'New', slug: 'new', agent: AGENT,
    });
    expect(prisma.__tx.cmsArtifactVersion.create).not.toHaveBeenCalled();
    expect(prisma.__tx.cmsVerificationEvent.create).toHaveBeenCalled();
  });

  it('fires callbacks AFTER commit — a failing consumer callback is the caller error, not a write failure', async () => {
    const emitEvent = vi.fn().mockRejectedValue(new Error('bus down'));
    await expect(
      proposeNewContent(prisma, ORG, { contentType: 'ARTICLE', title: 'N', slug: 'n', agent: AGENT }, { emitEvent })
    ).rejects.toThrow('bus down');
    // The transaction already committed — the callback failure never
    // masquerades as a CMS_260 write failure.
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('wraps an infra failure as CMS_260 with a ref and no event callback', async () => {
    prisma.__tx.cmsArtifact.create.mockRejectedValue(new Error('connection lost'));
    const emitEvent = vi.fn();
    await expect(
      proposeNewContent(prisma, ORG, { contentType: 'ARTICLE', title: 'N', slug: 'n', agent: AGENT }, { emitEvent })
    ).rejects.toThrow(/^\[CMS_260-/);
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('splits a duplicate-slug P2002 (from the CREATE) to CMS_121/409, never the CMS_260 infra wrap', async () => {
    // Without the split, a fixable name clash reads as "the proposal engine
    // failed" (a high-sev 500) instead of "pick another slug" (a 409). The
    // create's @@unique[contentType, slug, organizationId] fires P2002. The
    // ^-anchor already proves the wrap is CMS_121 and not a CMS_260-prefixed
    // message — no second assertion needed.
    prisma.__tx.cmsArtifact.create.mockRejectedValue(
      Object.assign(new Error('Unique constraint failed'), { code: 'P2002' })
    );
    const emitEvent = vi.fn();
    await expect(
      proposeNewContent(prisma, ORG, { contentType: 'ARTICLE', title: 'Dup', slug: 'dup', agent: AGENT }, { emitEvent })
    ).rejects.toThrow(/^\[CMS_121-/);
    expect(emitEvent).not.toHaveBeenCalled();
  });

  it('scopes the P2002→CMS_121 split to the CREATE only — a P2002 from the VERSION write is CMS_260 infra, not a slug clash', async () => {
    // The split lives in a narrow catch around tx.cmsArtifact.create, NOT a
    // transaction-wide `if (isP2002)`. So a unique-constraint conflict from a
    // DIFFERENT write (here the version create) must NOT be mislabeled as a
    // duplicate slug — it is genuine infra (CMS_260). A regression that widened
    // the catch back to the whole transaction would surface CMS_121 here and
    // fail. The create SUCCEEDS; only the version write collides.
    prisma.__tx.cmsArtifactVersion.create.mockRejectedValue(
      Object.assign(new Error('Unique constraint failed'), { code: 'P2002' })
    );
    const emitEvent = vi.fn();
    await expect(
      proposeNewContent(prisma, ORG, { contentType: 'ARTICLE', title: 'N', slug: 'n', bodyHtml: '<p>x</p>', agent: AGENT }, { emitEvent })
    ).rejects.toThrow(/^\[CMS_260-/);
    expect(emitEvent).not.toHaveBeenCalled();
  });
});

describe('proposeContentUpdate — org scoping + version race', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('resolves the artifact ORG-SCOPED inside the transaction — a cross-org artifactId is CMS_123 not-found, nothing written', async () => {
    prisma.__tx.cmsArtifact.findFirst.mockResolvedValue(null);
    await expect(
      proposeContentUpdate(prisma, ORG, 'other-orgs-artifact', { bodyHtml: '<p>x</p>', agent: AGENT })
    ).rejects.toThrow(/^\[CMS_123-/);
    expect(prisma.__tx.cmsArtifact.findFirst).toHaveBeenCalledWith({
      where: { id: 'other-orgs-artifact', organizationId: ORG },
    });
    expect(prisma.__tx.cmsArtifactVersion.create).not.toHaveBeenCalled();
    expect(prisma.__tx.cmsArtifact.update).not.toHaveBeenCalled();
  });

  it('assigns max(version)+1 from an orderBy-desc read inside the transaction — not count()+1 (gapped history: 3 rows, max 7 → mints 8)', async () => {
    prisma.__tx.cmsArtifactVersion.findFirst.mockResolvedValue({ id: 'ver-7', version: 7 });
    prisma.__tx.cmsArtifactVersion.create.mockResolvedValue({ id: 'ver-8', version: 8 });
    await proposeContentUpdate(prisma, ORG, 'art-1', { bodyHtml: '<p>v8</p>', agent: AGENT });
    expect(prisma.__tx.cmsArtifactVersion.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { artifactId: 'art-1' }, orderBy: { version: 'desc' } })
    );
    expect(prisma.__tx.cmsArtifactVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ version: 8 }) })
    );
    // db-level count is a tripwire — count()+1 was the defect.
    expect(prisma.cmsArtifactVersion.count).not.toHaveBeenCalled();
  });

  it('writes version + PROPOSED status + event in ONE transaction and stamps the event with organizationId', async () => {
    await proposeContentUpdate(prisma, ORG, 'art-1', { bodyHtml: '<p>x</p>', agent: AGENT });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.__tx.cmsArtifact.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'art-1' },
        data: expect.objectContaining({ status: 'PROPOSED', currentVersionId: 'ver-2' }),
      })
    );
    expect(prisma.__tx.cmsVerificationEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ organizationId: ORG, fromStatus: 'VERIFIED', toStatus: 'PROPOSED' }),
      })
    );
  });

  it('re-runs the whole transaction when a concurrent create loses the version race (P2002)', async () => {
    prisma.__tx.cmsArtifactVersion.findFirst
      .mockResolvedValueOnce({ id: 'ver-1', version: 1 })
      .mockResolvedValueOnce({ id: 'ver-2', version: 2 });
    prisma.__tx.cmsArtifactVersion.create
      .mockRejectedValueOnce(Object.assign(new Error('Unique constraint failed'), { code: 'P2002' }))
      .mockResolvedValueOnce({ id: 'ver-3', version: 3 });
    const result = await proposeContentUpdate(prisma, ORG, 'art-1', { bodyHtml: '<p>r</p>', agent: AGENT });
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(result.version).toBe(3);
  });

  it('gives up after 3 race attempts and wraps as CMS_261 — no infinite retry', async () => {
    prisma.__tx.cmsArtifactVersion.create.mockRejectedValue(
      Object.assign(new Error('Unique constraint failed'), { code: 'P2002' })
    );
    await expect(
      proposeContentUpdate(prisma, ORG, 'art-1', { bodyHtml: 'x', agent: AGENT })
    ).rejects.toThrow(/^\[CMS_261-/);
    expect(prisma.$transaction).toHaveBeenCalledTimes(3);
  });

  it('fires the proposal event callback AFTER commit with the minted version number', async () => {
    const emitEvent = vi.fn();
    await proposeContentUpdate(prisma, ORG, 'art-1', { bodyHtml: '<p>x</p>', agent: AGENT }, { emitEvent });
    expect(emitEvent).toHaveBeenCalledWith('cms.agent_proposal_submitted', expect.objectContaining({
      artifactId: 'art-1',
      type: 'content_update',
      version: 2,
    }));
  });
});
