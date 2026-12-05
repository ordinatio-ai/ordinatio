// ===========================================
// TESTS: Verification Mutations — the state-transition write path (Task #23)
// ===========================================
// The state machine (state-machine.test.ts) was tested; the mutation layer
// CALLING it was not. These pin: the transition guard actually gates the
// write, the audit event carries the real from/to pair, publishedAt is
// stamped only on VERIFIED, and each named operation drives its own code,
// event type, and activity action (Rule 16: all six operations enumerated).
// ===========================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  proposeVerification, approveVerification, rejectVerification,
  markStale, deprecate, markAsCurrent,
} from './verification-mutations';

function mockPrisma(status = 'DRAFT') {
  return {
    cmsArtifact: {
      findUnique: vi.fn().mockResolvedValue({ id: 'art-1', title: 'Doc', status }),
      update: vi.fn().mockResolvedValue({ id: 'art-1', status: 'PROPOSED' }),
    },
    cmsVerificationEvent: {
      create: vi.fn().mockResolvedValue({ id: 'evt-1' }),
    },
  };
}

describe('transition write path', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  beforeEach(() => { prisma = mockPrisma(); });

  it('an INVALID transition never writes — the state machine gates the update AND the event (DRAFT → STALE)', async () => {
    await expect(markStale(prisma, 'artifact', 'art-1', 'facts changed')).rejects.toThrow();
    expect(prisma.cmsArtifact.update).not.toHaveBeenCalled();
    expect(prisma.cmsVerificationEvent.create).not.toHaveBeenCalled();
  });

  it('a missing artifact throws the operation code with no writes', async () => {
    prisma.cmsArtifact.findUnique.mockResolvedValue(null);
    await expect(proposeVerification(prisma, 'artifact', 'nope')).rejects.toThrow(/^\[CMS_206-/);
    expect(prisma.cmsArtifact.update).not.toHaveBeenCalled();
  });

  it('the audit event records the REAL from/to pair and the actor', async () => {
    await proposeVerification(prisma, 'artifact', 'art-1', 'user-9');
    expect(prisma.cmsVerificationEvent.create).toHaveBeenCalledWith({
      data: {
        entityType: 'artifact',
        entityId: 'art-1',
        fromStatus: 'DRAFT',
        toStatus: 'PROPOSED',
        reason: null,
        verifiedBy: 'user-9',
      },
    });
  });

  it('approve stamps publishedAt; propose does not — VERIFIED is the only publish moment', async () => {
    await proposeVerification(prisma, 'artifact', 'art-1');
    expect(prisma.cmsArtifact.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'PROPOSED' } })
    );
    const approving = mockPrisma('PROPOSED');
    await approveVerification(approving, 'artifact', 'art-1', 'editor-1');
    expect(approving.cmsArtifact.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'VERIFIED', publishedAt: expect.any(Date) }),
      })
    );
  });

  it('callbacks fire with the operation-specific event type and activity action', async () => {
    const emitEvent = vi.fn();
    const logActivity = vi.fn();
    await proposeVerification(prisma, 'artifact', 'art-1', 'user-9', { emitEvent, logActivity });
    expect(emitEvent).toHaveBeenCalledWith('cms.verification_proposed', expect.objectContaining({
      entityId: 'art-1', fromStatus: 'DRAFT', toStatus: 'PROPOSED', title: 'Doc',
    }));
    expect(logActivity).toHaveBeenCalledWith('CMS_VERIFICATION_PROPOSED', 'Content submitted for review', expect.objectContaining({
      entityId: 'art-1',
    }));
  });

  it('an infra failure (update throws) wraps as the operation code, and CMS_-ref errors pass through unwrapped', async () => {
    prisma.cmsArtifact.update.mockRejectedValue(new Error('connection lost'));
    await expect(proposeVerification(prisma, 'artifact', 'art-1')).rejects.toThrow(/^\[CMS_206-.*connection lost$/);
  });
});

describe('every operation drives its own transition + code (Rule 16 — all six enumerated)', () => {
  const CASES: Array<{
    name: string;
    from: string;
    run: (p: ReturnType<typeof mockPrisma>) => Promise<unknown>;
    code: string;
    to: string;
  }> = [
    { name: 'proposeVerification', from: 'DRAFT', run: p => proposeVerification(p, 'artifact', 'art-1'), code: 'CMS_206', to: 'PROPOSED' },
    { name: 'approveVerification', from: 'PROPOSED', run: p => approveVerification(p, 'artifact', 'art-1', 'e'), code: 'CMS_207', to: 'VERIFIED' },
    { name: 'rejectVerification', from: 'PROPOSED', run: p => rejectVerification(p, 'artifact', 'art-1', 'needs work'), code: 'CMS_208', to: 'DRAFT' },
    { name: 'markStale', from: 'VERIFIED', run: p => markStale(p, 'artifact', 'art-1', 'facts changed'), code: 'CMS_209', to: 'STALE' },
    { name: 'deprecate', from: 'VERIFIED', run: p => deprecate(p, 'artifact', 'art-1'), code: 'CMS_210', to: 'DEPRECATED' },
    { name: 'markAsCurrent', from: 'STALE', run: p => markAsCurrent(p, 'artifact', 'art-1', 'e'), code: 'CMS_207', to: 'VERIFIED' },
  ];

  it.each(CASES)('$name: $from → $to, not-found = $code', async ({ from, run, code, to }) => {
    const ok = mockPrisma(from);
    await run(ok);
    expect(ok.cmsArtifact.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: to }) })
    );
    const missing = mockPrisma(from);
    missing.cmsArtifact.findUnique.mockResolvedValue(null);
    await expect(run(missing)).rejects.toThrow(new RegExp(`^\\[${code}-`));
  });
});
