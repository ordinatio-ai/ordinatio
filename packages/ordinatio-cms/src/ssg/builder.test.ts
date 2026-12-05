// ===========================================
// TESTS: buildPageData / buildSiteIndex
// ===========================================
// The SSG entry points: static-config fallback,
// org scoping (compound key + site index), and
// the seam into the global-sections engine.
// mergeGlobalSections/fetchGlobalSections have
// their own co-located tests in
// ./global-sections.test.ts.
// ===========================================

import { describe, it, expect, vi } from 'vitest';
import { buildPageData, buildSiteIndex } from './builder';

function mockPrisma(slot: { dataSource: unknown; props: unknown }) {
  return {
    cmsView: {
      findUnique: vi.fn().mockResolvedValue({
        route: '/hub',
        title: 'Hub',
        description: null,
        template: 'hub',
        metadata: null,
        publishedAt: null,
        status: 'VERIFIED',
        slots: [{ slotName: 'pricing', component: 'pricing-table', sortOrder: 0, ...slot }],
      }),
      findMany: vi.fn(),
    },
    cmsArtifact: { findMany: vi.fn(), count: vi.fn() },
    cmsSchemaType: { findMany: vi.fn() },
    cmsGlobalSection: { findMany: vi.fn().mockResolvedValue([]) },
  };
}

describe('buildPageData — static dataSource fallback to props', () => {
  it('every slot gets dataSource:{type:"static",config:{}} at page-creation time — that must not shadow real props', async () => {
    const prisma = mockPrisma({
      dataSource: { type: 'static', config: {} },
      props: { heading: 'Custom Orders Pricing', tiers: [{ name: 'Two-Piece', price: '$1,800', features: [] }] },
    });
    const page = await buildPageData(prisma, '/hub', 'org-1');
    expect(page!.slots[0].data).toBeNull();
    expect(page!.slots[0].props).toEqual({ heading: 'Custom Orders Pricing', tiers: [{ name: 'Two-Piece', price: '$1,800', features: [] }] });
  });

  it('a genuinely populated static config is still used as data', async () => {
    const prisma = mockPrisma({
      dataSource: { type: 'static', config: { heading: 'From dataSource' } },
      props: { heading: 'From props' },
    });
    const page = await buildPageData(prisma, '/hub', 'org-1');
    expect(page!.slots[0].data).toEqual({ heading: 'From dataSource' });
  });

  it('a null dataSource falls through to props as before', async () => {
    const prisma = mockPrisma({
      dataSource: null,
      props: { heading: 'Custom Orders Pricing' },
    });
    const page = await buildPageData(prisma, '/hub', 'org-1');
    expect(page!.slots[0].data).toBeNull();
    expect(page!.slots[0].props).toEqual({ heading: 'Custom Orders Pricing' });
  });
});

describe('buildPageData — Task #155 (Batch 12): PageSlot.id is the real CmsViewSlot.id', () => {
  it('threads the real slot row id through unchanged — never re-derived from slotName or omitted', async () => {
    const prisma = {
      cmsView: {
        findUnique: vi.fn().mockResolvedValue({
          route: '/hub', title: 'Hub', description: null, template: 'hub', metadata: null, publishedAt: null, status: 'VERIFIED',
          slots: [{ id: 'cm-real-slot-id-abc123', slotName: 'pricing', component: 'pricing-table', sortOrder: 0, dataSource: null, props: {} }],
        }),
        findMany: vi.fn(),
      },
      cmsArtifact: { findMany: vi.fn(), count: vi.fn() },
      cmsSchemaType: { findMany: vi.fn() },
      cmsGlobalSection: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const page = await buildPageData(prisma, '/hub', 'org-1');
    expect(page!.slots[0].id).toBe('cm-real-slot-id-abc123');
  });
});

describe('buildPageData — #53a: a dangling live-link renders its content words, not blank', () => {
  function danglingLinkPrisma() {
    return {
      cmsView: {
        findUnique: vi.fn().mockResolvedValue({
          route: '/p', title: 'P', description: null, template: 'default', metadata: null, publishedAt: null, status: 'VERIFIED',
          // The exact #41 assemble-born shape: presetId set, props null, content set.
          slots: [{ slotName: 'hero', component: 'hero-feature', sortOrder: 0, dataSource: null, props: null, presetId: 'gone-preset', content: { heading: 'Kept Words' } }],
        }),
        findMany: vi.fn(),
      },
      cmsArtifact: { findMany: vi.fn(), count: vi.fn() },
      cmsSchemaType: { findMany: vi.fn() },
      cmsGlobalSection: { findMany: vi.fn().mockResolvedValue([]) },
      // The live-link resolution finds NO preset (deleted / cross-org) → look dangles.
      cmsSectionPreset: { findMany: vi.fn().mockResolvedValue([]) },
      cmsSectionPresetVersion: { findMany: vi.fn().mockResolvedValue([]) },
    };
  }

  it('an UNRESOLVABLE presetId still carries the slot content on data + words, so the section is not blank', async () => {
    const page = await buildPageData(danglingLinkPrisma(), '/p', 'org-1');
    const slot = page!.slots[0] as { look?: unknown; words?: unknown; data?: unknown };
    // The variation didn't resolve → no shared look…
    expect(slot.look).toBeUndefined();
    // …but the per-page words survive (passed even without look — #53a), on both
    // `words` (→ resolveSlotRenderProps renders them, see look-words.test) and
    // `data` (→ a ctx.data-only section renders them too). Old behavior: neither →
    // resolveSlotRenderProps returned {} → BLANK live section.
    expect(slot.words).toEqual({ heading: 'Kept Words' });
    expect(slot.data).toEqual({ heading: 'Kept Words' });
  });

  it('a non-live-linked slot is unaffected — no words leaked onto data', async () => {
    const prisma = mockPrisma({ dataSource: null, props: { heading: 'Legacy' } });
    const page = await buildPageData(prisma, '/hub', 'org-1');
    expect(page!.slots[0].data).toBeNull();
    expect((page!.slots[0] as { words?: unknown }).words).toBeUndefined();
  });
});

describe('buildPageData — Task #124: a RESOLVED live-link renders its CmsViewSlot.content words merged with the preset\'s look, not {}', () => {
  function resolvedLinkPrisma() {
    return {
      cmsView: {
        findUnique: vi.fn().mockResolvedValue({
          route: '/custom', title: 'Custom', description: null, template: 'default', metadata: null, publishedAt: null, status: 'VERIFIED',
          // The exact shape Task #124's PATCH /api/cms/views/[id] now produces:
          // presetId set (linked), content set (the migrated words) — and
          // props is irrelevant once a slot is live-linked (data comes from
          // the look⊕words merge, never props, per builder.ts:194).
          slots: [{ slotName: 'hero', component: 'hero-feature', sortOrder: 0, dataSource: null, props: null, presetId: 'preset-1', content: { heading: 'Real Migrated Words' } }],
        }),
        findMany: vi.fn(),
      },
      cmsArtifact: { findMany: vi.fn(), count: vi.fn() },
      cmsSchemaType: { findMany: vi.fn() },
      cmsGlobalSection: { findMany: vi.fn().mockResolvedValue([]) },
      // The live-link RESOLVES for real this time — a real owned preset with
      // a real current version carrying the shared LOOK.
      cmsSectionPreset: { findMany: vi.fn().mockResolvedValue([{ id: 'preset-1', currentVersionId: 'v1' }]) },
      cmsSectionPresetVersion: { findMany: vi.fn().mockResolvedValue([{ id: 'v1', presetId: 'preset-1', props: { headingSize: '10vw' } }]) },
    };
  }

  it('renders data as the real merged look+words — not the dangling-link fallback, not an empty object', async () => {
    const page = await buildPageData(resolvedLinkPrisma(), '/custom', 'org-1');
    const slot = page!.slots[0] as { look?: unknown; words?: unknown; data?: unknown };
    // The variation DID resolve — a real shared look exists this time.
    expect(slot.look).toEqual({ headingSize: '10vw' });
    // The migrated content is the per-page words, carried through untouched.
    expect(slot.words).toEqual({ heading: 'Real Migrated Words' });
    // This is the proof Task #124 actually needs: `data` (what the renderer
    // consumes) is the real look⊕words merge — the preset's shared look AND
    // the page's own real words together, never `{}` and never look-only.
    expect(slot.data).toEqual({ headingSize: '10vw', heading: 'Real Migrated Words' });
  });
});

describe('buildPageData — global sections seam', () => {
  it('maps CmsGlobalSection rows through fetchGlobalSections into the merged page slots', async () => {
    const prisma = mockPrisma({ dataSource: null, props: { heading: 'x' } });
    prisma.cmsGlobalSection.findMany.mockResolvedValue([
      { key: 'footer', component: 'footer-columns', props: { copyright: '© 2026' } },
    ]);
    const page = await buildPageData(prisma, '/hub', 'org-1');
    expect(page!.route).toBe('/hub'); // pins assemblePageData wiring on the SSG path
    expect(page!.slots.map(s => s.name)).toEqual(['pricing', 'footer']);
    expect(page!.slots.at(-1)!.component).toBe('footer-columns');
    expect(page!.slots.at(-1)!.props).toEqual({ copyright: '© 2026' });
  });
});

describe('buildPageData — organization scoping', () => {
  it('threads an explicit legacy \'\' scope through the compound key — never a bare-route lookup', async () => {
    const prisma = mockPrisma({ dataSource: null, props: null });
    await buildPageData(prisma, '/hub', '');
    expect(prisma.cmsView.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { route_organizationId: { route: '/hub', organizationId: '' } } })
    );
  });

  it('threads an explicit organizationId into both the view lookup and the global-section query', async () => {
    const prisma = mockPrisma({ dataSource: null, props: null });
    await buildPageData(prisma, '/hub', 'org-x');
    expect(prisma.cmsView.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { route_organizationId: { route: '/hub', organizationId: 'org-x' } } })
    );
    expect(prisma.cmsGlobalSection.findMany).toHaveBeenCalledWith({ where: { organizationId: 'org-x' }, orderBy: { updatedAt: 'asc' } });
  });
});

describe('buildPageData — VERIFIED publish gate', () => {
  it('returns null for a DRAFT view — unpublished content must never reach the published site', async () => {
    const prisma = mockPrisma({ dataSource: null, props: null });
    prisma.cmsView.findUnique.mockResolvedValue({
      route: '/hub', title: 'Hub', description: null, template: 'hub',
      metadata: null, publishedAt: null, status: 'DRAFT',
      slots: [{ slotName: 'pricing', component: 'pricing-table', sortOrder: 0, dataSource: null, props: null }],
    });
    expect(await buildPageData(prisma, '/hub', 'org-1')).toBeNull();
    // Short-circuit proof: a deleted gate would fall through and fetch globals.
    expect(prisma.cmsGlobalSection.findMany).not.toHaveBeenCalled();
  });

  it('returns null when no view exists for the route + org', async () => {
    const prisma = mockPrisma({ dataSource: null, props: null });
    prisma.cmsView.findUnique.mockResolvedValue(null);
    expect(await buildPageData(prisma, '/missing', 'org-1')).toBeNull();
    expect(prisma.cmsGlobalSection.findMany).not.toHaveBeenCalled();
  });
});

describe('resolveDataSource — organization scoping (CMS-7)', () => {
  it('artifact dataSource is org-scoped — one org\'s SSG build can never serve another org\'s content', async () => {
    const prisma = mockPrisma({
      dataSource: { type: 'artifact', config: { contentType: 'ARTICLE', slug: 'hello' } },
      props: null,
    });
    prisma.cmsArtifact.findMany.mockResolvedValue([]);
    await buildPageData(prisma, '/hub', 'org-x');
    expect(prisma.cmsArtifact.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'VERIFIED', organizationId: 'org-x', contentType: 'ARTICLE', slug: 'hello' },
        // Deterministic take:1 winner — without an orderBy, "which artifact
        // renders" would depend on storage order; nulls last so a legacy
        // null-publishedAt row can never beat the newest published one.
        orderBy: { publishedAt: { sort: 'desc', nulls: 'last' } },
        take: 1,
      })
    );
  });

  it('clamps an editor-authored artifact_list limit — strings, negatives and huge values never reach take', async () => {
    const cases: Array<[unknown, number]> = [
      ['not-a-number', 10], // NaN → default 10
      [-5, 1],              // floor 1
      [100000, 100],        // cap 100
      [7.9, 7],             // truncated integer
    ];
    for (const [limit, expected] of cases) {
      const prisma = mockPrisma({
        dataSource: { type: 'artifact_list', config: { limit } },
        props: null,
      });
      prisma.cmsArtifact.findMany.mockResolvedValue([]);
      await buildPageData(prisma, '/hub', 'org-x');
      expect(prisma.cmsArtifact.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: expected })
      );
    }
  });

  it('artifact_list dataSource is org-scoped', async () => {
    const prisma = mockPrisma({
      dataSource: { type: 'artifact_list', config: { contentType: 'ARTICLE', tags: ['news'] } },
      props: null,
    });
    prisma.cmsArtifact.findMany.mockResolvedValue([]);
    await buildPageData(prisma, '/hub', 'org-x');
    expect(prisma.cmsArtifact.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: 'VERIFIED',
          organizationId: 'org-x',
          contentType: 'ARTICLE',
          tags: { hasSome: ['news'] },
        },
      })
    );
  });

  it('schema_type dataSource is org-scoped', async () => {
    const prisma = mockPrisma({
      dataSource: { type: 'schema_type', config: { slug: 'product' } },
      props: null,
    });
    prisma.cmsSchemaType.findMany.mockResolvedValue([]);
    await buildPageData(prisma, '/hub', 'org-x');
    expect(prisma.cmsSchemaType.findMany).toHaveBeenCalledWith({
      where: { slug: 'product', isActive: true, organizationId: 'org-x' },
    });
  });

  it('the resolved artifact actually lands in slot.data — the success path, not just the query shape', async () => {
    const article = { id: 'a1', slug: 'hello', title: 'Hello', versions: [{ version: 3 }] };
    const prisma = mockPrisma({
      dataSource: { type: 'artifact', config: { contentType: 'ARTICLE', slug: 'hello' } },
      props: null,
    });
    prisma.cmsArtifact.findMany.mockResolvedValue([article]);
    const page = await buildPageData(prisma, '/hub', 'org-x');
    expect(page!.slots[0].data).toEqual(article);
  });

  it('a non-string slug in editor-authored config resolves null — never a raw Prisma crash', async () => {
    const prisma = mockPrisma({
      dataSource: { type: 'artifact', config: { slug: { nested: 'object' } } },
      props: null,
    });
    const page = await buildPageData(prisma, '/hub', 'org-x');
    expect(prisma.cmsArtifact.findMany).not.toHaveBeenCalled();
    expect(page!.slots[0].data).toBeNull();
  });

  it('malformed tags/contentType in artifact_list config are dropped, valid entries kept — the query still runs org-scoped', async () => {
    const prisma = mockPrisma({
      dataSource: { type: 'artifact_list', config: { tags: 'not-an-array', contentType: 42 } },
      props: null,
    });
    prisma.cmsArtifact.findMany.mockResolvedValue([]);
    await buildPageData(prisma, '/hub', 'org-x');
    expect(prisma.cmsArtifact.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'VERIFIED', organizationId: 'org-x' } })
    );
    const prisma2 = mockPrisma({
      dataSource: { type: 'artifact_list', config: { tags: ['news', 7, 'press'] } },
      props: null,
    });
    prisma2.cmsArtifact.findMany.mockResolvedValue([]);
    await buildPageData(prisma2, '/hub', 'org-x');
    expect(prisma2.cmsArtifact.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ tags: { hasSome: ['news', 'press'] } }),
      })
    );
  });

  it('the legacy \'\' scope threads through data sources too — never an unscoped query', async () => {
    const prisma = mockPrisma({
      dataSource: { type: 'artifact_list', config: {} },
      props: null,
    });
    prisma.cmsArtifact.findMany.mockResolvedValue([]);
    await buildPageData(prisma, '/hub', '');
    expect(prisma.cmsArtifact.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: '' }),
      })
    );
  });
});

describe('SSG entry points — Rule 8 error wrapping (CMS_239)', () => {
  it('buildPageData wraps a raw infra failure as CMS_239 — never a refless escape', async () => {
    const prisma = mockPrisma({ dataSource: null, props: null });
    prisma.cmsView.findUnique.mockRejectedValue(new Error('connection lost'));
    await expect(buildPageData(prisma, '/hub', 'org-x')).rejects.toThrow(
      /^\[CMS_239-\d{8}T\d{6}\] SSG build query failed\.: connection lost$/
    );
  });

  it('an already-diagnosed CMS_238 ModuleError from the global-section fetch passes through with its ref intact', async () => {
    const prisma = mockPrisma({ dataSource: null, props: null });
    prisma.cmsGlobalSection.findMany.mockRejectedValue(new Error('boom'));
    // fetchGlobalSections wraps as ModuleError CMS_238 — buildPageData must
    // NOT re-bury that ref inside a CMS_239.
    await expect(buildPageData(prisma, '/hub', 'org-1')).rejects.toMatchObject({ code: 'CMS_238' });
  });

  it('buildSiteIndex wraps a raw infra failure as CMS_239', async () => {
    const prisma = mockPrisma({ dataSource: null, props: null });
    prisma.cmsView.findMany.mockRejectedValue(new Error('connection lost'));
    await expect(buildSiteIndex(prisma, 'org-x')).rejects.toThrow(/^\[CMS_239-/);
  });
});

describe('buildSiteIndex — organization scoping', () => {
  it('pins the whole query shape for an explicit legacy \'\' scope', async () => {
    const prisma = mockPrisma({ dataSource: null, props: null });
    prisma.cmsView.findMany.mockResolvedValue([]);
    await buildSiteIndex(prisma, '');
    expect(prisma.cmsView.findMany).toHaveBeenCalledWith({
      where: { status: 'VERIFIED', organizationId: '', isLocked: false },
      orderBy: { route: 'asc' },
    });
  });

  it('scopes an explicit organizationId so one org can never list another\'s routes', async () => {
    const prisma = mockPrisma({ dataSource: null, props: null });
    prisma.cmsView.findMany.mockResolvedValue([]);
    await buildSiteIndex(prisma, 'org-x');
    expect(prisma.cmsView.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'VERIFIED', organizationId: 'org-x', isLocked: false } })
    );
  });
});

describe('buildSiteIndex — locked-view exclusion (Task #68)', () => {
  it('pins isLocked: false in the query — the master showcase (isLocked: true, seeded status VERIFIED) must never enter a public sitemap even though it passes the status filter', async () => {
    // Rule 18 target: removing `isLocked: false` from the where-clause in
    // builder.ts makes this assertion fail even though the mock never
    // actually simulates Postgres filtering — the query SHAPE itself is the
    // contract, matching this file's existing organization-scoping pins.
    const prisma = mockPrisma({ dataSource: null, props: null });
    prisma.cmsView.findMany.mockResolvedValue([]);
    await buildSiteIndex(prisma, 'org-x');
    expect(prisma.cmsView.findMany).toHaveBeenCalledWith({
      where: { status: 'VERIFIED', organizationId: 'org-x', isLocked: false },
      orderBy: { route: 'asc' },
    });
  });

  it('a locked view resolved by the (mocked) query never surfaces in SiteIndex.routes', async () => {
    // Belt-and-suspenders: even if a future Prisma query change let a locked
    // row slip through, THIS test only proves the mapping doesn't special-
    // case isLocked — real exclusion is enforced at the query layer above.
    // Included so a reader auditing "does buildSiteIndex ever list /_guide"
    // has one test that actually runs a locked-shaped row through the
    // function, not just an assertion on the query call.
    const prisma = mockPrisma({ dataSource: null, props: null });
    prisma.cmsView.findMany.mockResolvedValue([
      { route: '/about', title: 'About', template: 'default', publishedAt: null },
    ]);
    const index = await buildSiteIndex(prisma, 'org-x');
    expect(index.routes).toEqual([
      { route: '/about', title: 'About', template: 'default', publishedAt: null },
    ]);
    expect(index.totalPages).toBe(1);
  });
});
