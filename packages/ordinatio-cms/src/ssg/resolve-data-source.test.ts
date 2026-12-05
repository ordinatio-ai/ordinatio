// ===========================================
// TESTS: resolve-data-source — resolveDataSource
// ===========================================
// Direct co-located pin for the per-slot dataSource switch extracted from
// builder.ts (Task #79/W18C). Also indirectly exercised end-to-end through
// builder.test.ts's buildPageData cases, but this file pins each branch's
// own org-scoping and fallback contract directly, isolated from the page-
// assembly path.
// ===========================================

import { describe, it, expect, vi } from 'vitest';
import { resolveDataSource } from './resolve-data-source';

const ORG = 'org-1';

describe('resolveDataSource — artifact branch', () => {
  it('org-scopes the query and returns the newest published match (B7: dropping organizationId from the where-clause would let one org\'s page render another org\'s content)', async () => {
    const findMany = vi.fn().mockResolvedValue([{ id: 'a1', title: 'Hello' }]);
    const db = { cmsArtifact: { findMany }, cmsSchemaType: { findMany: vi.fn() } };
    const result = await resolveDataSource(db, { type: 'artifact', config: { slug: 'hello', contentType: 'ARTICLE' } }, ORG);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ status: 'VERIFIED', organizationId: ORG, slug: 'hello', contentType: 'ARTICLE' }) })
    );
    expect(result).toEqual({ id: 'a1', title: 'Hello' });
  });

  it('returns null when config.slug is missing or not a string, without querying (B7: an editor-authored malformed config must not reach Prisma as a malformed query)', async () => {
    const findMany = vi.fn();
    const db = { cmsArtifact: { findMany }, cmsSchemaType: { findMany: vi.fn() } };
    expect(await resolveDataSource(db, { type: 'artifact', config: {} }, ORG)).toBeNull();
    expect(findMany).not.toHaveBeenCalled();
  });
});

describe('resolveDataSource — artifact_list branch', () => {
  it('clamps limit into [1, 100] and org-scopes the query (B7: an unclamped attacker/editor-controlled limit could request an unbounded result set)', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const db = { cmsArtifact: { findMany }, cmsSchemaType: { findMany: vi.fn() } };
    await resolveDataSource(db, { type: 'artifact_list', config: { limit: 9999 } }, ORG);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ organizationId: ORG }), take: 100 }));
  });
});

describe('resolveDataSource — schema_type branch', () => {
  it('org-scopes the query and returns the first match (B7: a bare-slug lookup would let one org\'s page resolve another org\'s schema type)', async () => {
    const findMany = vi.fn().mockResolvedValue([{ id: 's1', slug: 'testimonial' }]);
    const db = { cmsArtifact: { findMany: vi.fn() }, cmsSchemaType: { findMany } };
    const result = await resolveDataSource(db, { type: 'schema_type', config: { slug: 'testimonial' } }, ORG);
    expect(findMany).toHaveBeenCalledWith({ where: { slug: 'testimonial', isActive: true, organizationId: ORG } });
    expect(result).toEqual({ id: 's1', slug: 'testimonial' });
  });
});

describe('resolveDataSource — static and unknown branches', () => {
  it('delegates the static branch to staticConfigToData\'s empty-vs-populated rule (B7: reimplementing the rule here instead of delegating could drift from builder.ts\'s copy)', async () => {
    const db = { cmsArtifact: { findMany: vi.fn() }, cmsSchemaType: { findMany: vi.fn() } };
    expect(await resolveDataSource(db, { type: 'static', config: {} }, ORG)).toBeNull();
    expect(await resolveDataSource(db, { type: 'static', config: { heading: 'Hi' } }, ORG)).toEqual({ heading: 'Hi' });
  });

  it('returns null for an unrecognized dataSource type, without throwing (B7: an unhandled type must degrade gracefully, not crash the whole page build)', async () => {
    const db = { cmsArtifact: { findMany: vi.fn() }, cmsSchemaType: { findMany: vi.fn() } };
    expect(await resolveDataSource(db, { type: 'not-a-real-type', config: {} }, ORG)).toBeNull();
  });
});
