// ===========================================
// TESTS: artifact-mutation-shared — isP2002 + withVersionRaceRetry
// ===========================================
// Direct unit coverage for the two runtime helpers (types are compile-time
// only, not testable). Also indirectly exercised through
// artifact-mutations.test.ts's P2002-retry scenarios, but this file pins
// the helpers' own contract directly (B7: the specific wrong implementation
// each test would catch).
// ===========================================

import { describe, it, expect, vi } from 'vitest';
import { isP2002, withVersionRaceRetry } from './artifact-mutation-shared';

describe('isP2002', () => {
  it('returns true only for a Prisma P2002 error object (B7: matching on message text or any truthy code would misclassify other Prisma errors as a slug/version race)', () => {
    expect(isP2002({ code: 'P2002' })).toBe(true);
    expect(isP2002({ code: 'P2025' })).toBe(false);
    expect(isP2002(new Error('Unique constraint failed'))).toBe(false);
    expect(isP2002(null)).toBe(false);
    expect(isP2002(undefined)).toBe(false);
  });
});

describe('withVersionRaceRetry', () => {
  it('returns the result on the first success without retrying (B7: an off-by-one retry count would re-run even a first-try success)', async () => {
    const run = vi.fn().mockResolvedValue('ok');
    await expect(withVersionRaceRetry(run)).resolves.toBe('ok');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('retries on P2002 and returns the eventual success (B7: not catching P2002 specifically would let a transient version race propagate as a hard failure)', async () => {
    const run = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('collision'), { code: 'P2002' }))
      .mockResolvedValueOnce('ok-after-retry');
    await expect(withVersionRaceRetry(run)).resolves.toBe('ok-after-retry');
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('rethrows a non-P2002 error immediately, without retrying (B7: retrying every error would mask a genuine infra failure behind 3 wasted attempts)', async () => {
    const run = vi.fn().mockRejectedValue(new Error('connection lost'));
    await expect(withVersionRaceRetry(run)).rejects.toThrow('connection lost');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('gives up after exactly 3 attempts and throws the last P2002 error (B7: an unbounded retry loop would hang forever under a sustained collision)', async () => {
    const run = vi.fn().mockRejectedValue(Object.assign(new Error('collision'), { code: 'P2002' }));
    await expect(withVersionRaceRetry(run)).rejects.toMatchObject({ code: 'P2002' });
    expect(run).toHaveBeenCalledTimes(3);
  });
});
