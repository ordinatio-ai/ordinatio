// ===========================================
// TESTS: artifact-create-update — direct co-located pin
// ===========================================
// createArtifact/updateArtifact's exhaustive behavior suite (org scoping,
// P2002 handling, version races, callback timing) lives in
// artifact-mutations.test.ts, which imports the SAME function objects
// through the re-export barrel (./artifact-mutations) — not a duplicate
// implementation. This file pins the two contracts most load-bearing to
// THIS split specifically: the atomic artifact+version-1 transaction stays
// intact after extraction, and importing directly from this file (bypassing
// the barrel) yields identical behavior.
// ===========================================

import { describe, it, expect, vi } from 'vitest';
import { createArtifact, updateArtifact } from './artifact-create-update';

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
      findUnique: vi.fn().mockResolvedValue(null),
    },
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    __tx: tx,
  };
  return db;
}

describe('createArtifact (direct import, not via the barrel)', () => {
  it('creates the artifact + version 1 + currentVersionId link inside ONE transaction (B7: extracting this function into its own file could accidentally split the transaction across two db.$transaction calls)', async () => {
    const prisma = mockPrisma();
    await createArtifact(prisma, ORG, { contentType: 'ARTICLE', title: 'Hello', slug: 'hello', bodyHtml: '<p>hi</p>' });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.__tx.cmsArtifact.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ organizationId: ORG }) })
    );
    expect(prisma.__tx.cmsArtifactVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ artifactId: 'art-1', version: 1 }) })
    );
    expect(prisma.__tx.cmsArtifact.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { currentVersionId: 'ver-1' } })
    );
  });
});

describe('updateArtifact (direct import, not via the barrel)', () => {
  it('resolves the row org-scoped INSIDE the transaction — never a bare-id lookup (B7: extraction dropping the organizationId filter would let a cross-org id resolve)', async () => {
    const prisma = mockPrisma();
    await updateArtifact(prisma, ORG, 'art-1', { title: 'New Title' });
    expect(prisma.__tx.cmsArtifact.findFirst).toHaveBeenCalledWith({
      where: { id: 'art-1', organizationId: ORG },
    });
  });

  it('a cross-org id behaves exactly like a nonexistent id — CMS_123, no write (B7: the org check moving out of the transaction would open a TOCTOU window)', async () => {
    const prisma = mockPrisma();
    prisma.__tx.cmsArtifact.findFirst.mockResolvedValue(null);
    await expect(updateArtifact(prisma, ORG, 'other-orgs-artifact', { title: 'X' })).rejects.toThrow(/^\[CMS_123-/);
    expect(prisma.__tx.cmsArtifact.update).not.toHaveBeenCalled();
  });
});
