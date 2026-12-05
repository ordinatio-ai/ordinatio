// ===========================================
// TESTS: AI Updates Feed (Task #23)
// ===========================================

import { describe, it, expect, vi } from 'vitest';
import { buildUpdatesFeed } from './updates';

function event(overrides: Record<string, unknown> = {}) {
  return {
    id: 'e1',
    entityType: 'artifact',
    entityId: 'a1',
    toStatus: 'VERIFIED',
    reason: null,
    createdAt: new Date('2026-07-01T00:00:00Z'),
    ...overrides,
  };
}

function mockPrisma(rows: Record<string, unknown>[] = []) {
  return {
    cmsVerificationEvent: { findMany: vi.fn().mockResolvedValue(rows) },
    cmsArtifact: { findMany: vi.fn() },
  };
}

describe('buildUpdatesFeed', () => {
  it('queries events since the given date, newest first, capped at the limit', async () => {
    const prisma = mockPrisma();
    const since = new Date('2026-06-01T00:00:00Z');
    const feed = await buildUpdatesFeed(prisma, { since, limit: 25 });
    expect(prisma.cmsVerificationEvent.findMany).toHaveBeenCalledWith({
      where: { createdAt: { gte: since } },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
    expect(feed.since).toBe('2026-06-01T00:00:00.000Z');
  });

  it('maps EVERY toStatus to its consumer-facing type — VERIFIED→published, STALE→stale, DEPRECATED→archived, else→updated (Rule 16 enumeration)', async () => {
    const prisma = mockPrisma([
      event({ id: 'e1', toStatus: 'VERIFIED' }),
      event({ id: 'e2', toStatus: 'STALE' }),
      event({ id: 'e3', toStatus: 'DEPRECATED' }),
      event({ id: 'e4', toStatus: 'PROPOSED' }),
    ]);
    const feed = await buildUpdatesFeed(prisma);
    expect(feed.updates.map(u => u.type)).toEqual(['published', 'stale', 'archived', 'updated']);
    expect(feed.updates[0]).toMatchObject({
      id: 'e1', entityType: 'artifact', entityId: 'a1', timestamp: '2026-07-01T00:00:00.000Z',
    });
  });

  it('defaults to the last 7 days when no since is given', async () => {
    const prisma = mockPrisma();
    const before = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const feed = await buildUpdatesFeed(prisma);
    const after = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const sinceMs = new Date(feed.since).getTime();
    expect(sinceMs).toBeGreaterThanOrEqual(before - 1000);
    expect(sinceMs).toBeLessThanOrEqual(after + 1000);
  });
});
