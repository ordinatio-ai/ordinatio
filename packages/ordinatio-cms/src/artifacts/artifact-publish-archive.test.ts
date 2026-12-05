// ===========================================
// TESTS: artifact-publish-archive — direct co-located pin
// ===========================================
// publishArtifact/archiveArtifact's exhaustive behavior suite lives in
// artifact-mutations.test.ts, which imports the SAME function objects
// through the re-export barrel (./artifact-mutations). This file pins the
// two contracts most load-bearing to THIS split: the check-then-write
// transaction stays atomic after extraction, and the DEPRECATED-publish
// refusal keeps its own distinct code.
// ===========================================

import { describe, it, expect, vi } from 'vitest';
import { publishArtifact, archiveArtifact } from './artifact-publish-archive';

const ORG = 'org-1';

function mockPrisma(initialStatus: string) {
  const tx = {
    cmsArtifact: {
      findFirst: vi.fn().mockResolvedValue({ id: 'art-1', title: 'Hello', status: initialStatus, organizationId: ORG }),
      update: vi.fn().mockResolvedValue({ id: 'art-1', title: 'Hello', status: 'VERIFIED' }),
    },
  };
  const db = {
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    __tx: tx,
  };
  return db;
}

describe('publishArtifact (direct import, not via the barrel)', () => {
  it('resolves the row org-scoped INSIDE the transaction and publishes through the tx client (B7: extraction dropping the transaction wrapper would let a concurrent archive interleave between the check and the write)', async () => {
    const prisma = mockPrisma('DRAFT');
    await publishArtifact(prisma, ORG, 'art-1', 'user-1');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.__tx.cmsArtifact.findFirst).toHaveBeenCalledWith({ where: { id: 'art-1', organizationId: ORG } });
    expect(prisma.__tx.cmsArtifact.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'VERIFIED' }) })
    );
  });

  it('refuses to publish DEPRECATED content with its own code, CMS_126, not the CMS_124 infra wrap (B7: extraction merging the two codes would make a deliberate refusal indistinguishable from a genuine infra failure)', async () => {
    const prisma = mockPrisma('DEPRECATED');
    await expect(publishArtifact(prisma, ORG, 'art-1', 'user-1')).rejects.toThrow(/^\[CMS_126-/);
    expect(prisma.__tx.cmsArtifact.update).not.toHaveBeenCalled();
  });
});

describe('archiveArtifact (direct import, not via the barrel)', () => {
  it('resolves the row org-scoped INSIDE the transaction and archives through the tx client (B7: same TOCTOU risk as publishArtifact if the transaction boundary were lost during extraction)', async () => {
    const prisma = mockPrisma('VERIFIED');
    await archiveArtifact(prisma, ORG, 'art-1');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.__tx.cmsArtifact.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'DEPRECATED' } })
    );
  });

  it('a cross-org id is CMS_123 not-found, no write (B7: extraction dropping the organizationId filter would let a cross-org id resolve and archive another org\'s content)', async () => {
    const prisma = mockPrisma('VERIFIED');
    prisma.__tx.cmsArtifact.findFirst.mockResolvedValue(null);
    await expect(archiveArtifact(prisma, ORG, 'other-orgs-artifact')).rejects.toThrow(/^\[CMS_123-/);
    expect(prisma.__tx.cmsArtifact.update).not.toHaveBeenCalled();
  });
});
