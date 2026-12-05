// ===========================================
// TESTS: buildPreviewPageData
// ===========================================
// The preview twin of buildPageData — same merge,
// static-config, and assembly rules. Route tests
// in apps/web are the Rule 20a trace-through; these
// pin the builder's own contract.
// ===========================================

import { describe, it, expect, vi } from 'vitest';
import { buildPreviewPageData, type PreviewView } from './preview';

// The helper default is a fixture value; where scope-correctness is the
// point, the test passes it explicitly and asserts it (two-scope test).
function makeView(slots: PreviewView['slots'], organizationId = 'org-a'): PreviewView {
  return {
    route: '/hub',
    title: 'Hub',
    description: 'A hub page',
    template: 'hub',
    metadata: { og: 'x' },
    publishedAt: new Date('2026-01-01T00:00:00Z'),
    organizationId,
    slots,
  };
}

const emptyDb = () => ({ cmsGlobalSection: { findMany: vi.fn().mockResolvedValue([]) } });

describe('buildPreviewPageData — Task #155 (Batch 12): PageSlot.id is the real CmsViewSlot.id', () => {
  it('threads the real slot row id through unchanged — never re-derived from slotName or omitted', async () => {
    const page = await buildPreviewPageData(
      emptyDb(),
      makeView([{ id: 'cm-real-preview-slot-id-xyz', slotName: 'pricing', component: 'pricing-table', dataSource: null, props: { heading: 'x' }, sortOrder: 3 }])
    );
    expect((page.slots[0] as { id?: string }).id).toBe('cm-real-preview-slot-id-xyz');
  });
});

describe('buildPreviewPageData', () => {
  it('assembles every PageData field from the view — all 8 enumerated (Rule 16)', async () => {
    const page = await buildPreviewPageData(
      emptyDb(),
      makeView([{ slotName: 'pricing', component: 'pricing-table', dataSource: null, props: { heading: 'x' }, sortOrder: 3 }])
    );
    expect(page.route).toBe('/hub');
    expect(page.title).toBe('Hub');
    expect(page.description).toBe('A hub page');
    expect(page.template).toBe('hub');
    expect(page.metadata).toEqual({ og: 'x' });
    // sortOrder 0, not the input's 3: mergeGlobalSections renumbers
    // sequentially on every path — one output convention (see its JSDoc).
    expect(page.slots).toEqual([
      { name: 'pricing', component: 'pricing-table', data: { heading: 'x' }, props: { heading: 'x' }, sortOrder: 0 },
    ]);
    expect(page.publishedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(Number.isNaN(Date.parse(page.builtAt))).toBe(false);
  });

  it('an empty static config falls through to props, never {}', async () => {
    const page = await buildPreviewPageData(
      emptyDb(),
      makeView([{ slotName: 'pricing', component: 'pricing-table', dataSource: { type: 'static', config: {} }, props: { heading: 'Real' }, sortOrder: 0 }])
    );
    expect(page.slots[0].data).toEqual({ heading: 'Real' });
  });

  it('a populated static config is used as data', async () => {
    const page = await buildPreviewPageData(
      emptyDb(),
      makeView([{ slotName: 'pricing', component: 'pricing-table', dataSource: { type: 'static', config: { heading: 'From config' } }, props: { heading: 'From props' }, sortOrder: 0 }])
    );
    expect(page.slots[0].data).toEqual({ heading: 'From config' });
    expect(page.slots[0].props).toEqual({ heading: 'From props' });
  });

  it('merges fetched global sections around the view\'s own slots and scopes the query', async () => {
    const findMany = vi.fn().mockResolvedValue([
      { key: 'footer', component: 'footer-columns', props: { c: '©' } },
    ]);
    const page = await buildPreviewPageData(
      { cmsGlobalSection: { findMany } },
      makeView([{ slotName: 'hero', component: 'clip-reveal-hero', dataSource: null, props: null, sortOrder: 0 }])
    );
    expect(findMany).toHaveBeenCalledWith({ where: { organizationId: 'org-a' }, orderBy: { updatedAt: 'asc' } });
    expect(page.slots.map(s => s.name)).toEqual(['hero', 'footer']);
    expect(page.slots.at(-1)!.component).toBe('footer-columns');
  });

  it('reads the global-section scope from the view row itself — two views, two scopes, never a constant', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const db = { cmsGlobalSection: { findMany } };
    await buildPreviewPageData(db, makeView([], 'org-a'));
    await buildPreviewPageData(db, makeView([], 'org-b'));
    expect(findMany).toHaveBeenNthCalledWith(1, { where: { organizationId: 'org-a' }, orderBy: { updatedAt: 'asc' } });
    expect(findMany).toHaveBeenNthCalledWith(2, { where: { organizationId: 'org-b' }, orderBy: { updatedAt: 'asc' } });
  });

  it('a db without the cmsGlobalSection delegate yields the view\'s own slots only', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const page = await buildPreviewPageData(
        {},
        makeView([{ slotName: 'hero', component: 'clip-reveal-hero', dataSource: null, props: null, sortOrder: 0 }])
      );
      expect(page.slots.map(s => s.name)).toEqual(['hero']);
      expect(warn.mock.calls[0][0]).toContain('[@ordinatio/cms] CmsGlobalSection model not found');
    } finally {
      warn.mockRestore();
    }
  });

  it('KNOWN, PRE-EXISTING DIVERGENCE: a non-live-linked, no-dataSource slot with real props renders that props on `data` in preview, unlike the published build', async () => {
    // Documents divergence #1 from this function's JSDoc, made concrete: some
    // registered sections (article.ts's renderArticleDetail, and renderArticleList's
    // `articles` field) read `ctx.data` WITHOUT a `?? ctx.props` fallback, so they
    // are always artifact/dataSource-fed in production and never render raw
    // `props` at all. buildPageData's OWN `data` field for this same slot shape
    // (no dataSource, no live-link) is `null` — so a props-only "article-detail"
    // slot (a legacy/pre-dataSource state, not a supported authoring path) would
    // render its title/body in the EDITOR PREVIEW but render nothing on the
    // published site. This is NOT a regression from this task and NOT fixed by
    // it — it is the pre-existing "historical preview contract" the top-level
    // JSDoc already names — pinned here so a future change to this fallback
    // doesn't silently alter (or silently "fix", without an explicit decision)
    // a divergence a maintainer needs to know is real before touching it.
    const page = await buildPreviewPageData(
      emptyDb(),
      makeView([{ slotName: 'article', component: 'article-detail', dataSource: null, props: { title: 'Custom Page Title' }, sortOrder: 0 }])
    );
    expect(page.slots[0].data).toEqual({ title: 'Custom Page Title' });
  });
});

describe('buildPreviewPageData — #53a: preview parity with buildPageData for a dangling live-link', () => {
  function danglingLinkDb() {
    return {
      cmsGlobalSection: { findMany: vi.fn().mockResolvedValue([]) },
      // The live-link resolution finds NO preset (deleted / cross-org) → look dangles.
      cmsSectionPreset: { findMany: vi.fn().mockResolvedValue([]) },
      cmsSectionPresetVersion: { findMany: vi.fn().mockResolvedValue([]) },
    };
  }

  it('an UNRESOLVABLE presetId still carries the slot content on data + words, so the preview is not blank', async () => {
    const page = await buildPreviewPageData(
      danglingLinkDb(),
      makeView([
        // The exact #41 assemble-born shape: presetId set, props null, content set.
        { slotName: 'hero', component: 'hero-feature', dataSource: null, props: null, presetId: 'gone-preset', content: { heading: 'Kept Words' }, sortOrder: 0 },
      ])
    );
    const slot = page.slots[0] as { look?: unknown; words?: unknown; data?: unknown };
    // The variation didn't resolve → no shared look…
    expect(slot.look).toBeUndefined();
    // …but the per-page words survive (passed even without look — #53a), on both
    // `words` (→ resolveSlotRenderProps renders them) and `data` (→ a
    // ctx.data-only section renders them too). Before this fix: neither →
    // BLANK preview, while the published SSG page (buildPageData) rendered them.
    expect(slot.words).toEqual({ heading: 'Kept Words' });
    expect(slot.data).toEqual({ heading: 'Kept Words' });
  });

  it('a non-live-linked slot is unaffected — no words leaked onto data, byte-identical to before', async () => {
    const page = await buildPreviewPageData(
      danglingLinkDb(),
      makeView([{ slotName: 'pricing', component: 'pricing-table', dataSource: null, props: { heading: 'Legacy' }, sortOrder: 0 }])
    );
    expect(page.slots[0].data).toEqual({ heading: 'Legacy' });
    expect((page.slots[0] as { words?: unknown }).words).toBeUndefined();
  });

  it('a RESOLVED live-link still merges look⊕words identically on data, props, look, and words (no regression)', async () => {
    const db = {
      cmsGlobalSection: { findMany: vi.fn().mockResolvedValue([]) },
      cmsSectionPreset: { findMany: vi.fn().mockResolvedValue([{ id: 'preset-1', currentVersionId: 'v1' }]) },
      // hero-feature's real look/words split (SECTION_LOOK_WORDS): backgroundUrl
      // is look, heading/subheading are words — a variation's stored props are
      // its LOOK-only keys, never a words key (see the #38 classification).
      cmsSectionPresetVersion: { findMany: vi.fn().mockResolvedValue([{ id: 'v1', presetId: 'preset-1', props: { backgroundUrl: 'https://cdn/shared-bg.jpg' } }]) },
    };
    // A live-linked slot legitimately still carries a non-null `props` value
    // (e.g. legacy content not yet migrated to the words split) — used here
    // instead of null so the "props passes through untouched" assertion below
    // is a real round-trip, not just a null-stays-null check.
    const page = await buildPreviewPageData(
      db,
      makeView([
        { slotName: 'hero', component: 'hero-feature', dataSource: null, props: { legacyKey: 'untouched' }, presetId: 'preset-1', content: { heading: 'Per-page heading', subheading: 'Per-page words' }, sortOrder: 0 },
      ])
    );
    const slot = page.slots[0] as { look?: unknown; words?: unknown; data?: unknown; props?: unknown };
    expect(slot.look).toEqual({ backgroundUrl: 'https://cdn/shared-bg.jpg' });
    expect(slot.words).toEqual({ heading: 'Per-page heading', subheading: 'Per-page words' });
    expect(slot.data).toEqual({ backgroundUrl: 'https://cdn/shared-bg.jpg', heading: 'Per-page heading', subheading: 'Per-page words' });
    // `props` passes through UNMODIFIED (its own non-null value survives) — only
    // `data`/`look`/`words` carry the merge, so a regression that started
    // overwriting `props` with the merge (a plausible slip given all four
    // fields are juggled together a few lines apart) would fail this, not just
    // the assertions above.
    expect(slot.props).toEqual({ legacyKey: 'untouched' });
  });

  it('on a same-key collision between look and words, words wins (spread-order precedence)', async () => {
    // mergeLookWords is `{ ...look, ...words }` — words spread LAST so it wins
    // on a shared key. Every real write path (splitLookWords) keeps look/words
    // disjoint by construction, so a `content` blob actually containing a
    // look-classified key (`backgroundUrl` for hero-feature) isn't reachable
    // through any producer in this package today — this is a pure unit test
    // of mergeLookWords's spread-order guarantee itself, pinning a precedence
    // nothing else in the package exercises, not a claim that this exact input
    // shape occurs in production.
    const db = {
      cmsGlobalSection: { findMany: vi.fn().mockResolvedValue([]) },
      cmsSectionPreset: { findMany: vi.fn().mockResolvedValue([{ id: 'preset-1', currentVersionId: 'v1' }]) },
      cmsSectionPresetVersion: { findMany: vi.fn().mockResolvedValue([{ id: 'v1', presetId: 'preset-1', props: { backgroundUrl: 'https://cdn/shared-bg.jpg' } }]) },
    };
    const page = await buildPreviewPageData(
      db,
      makeView([
        { slotName: 'hero', component: 'hero-feature', dataSource: null, props: null, presetId: 'preset-1', content: { backgroundUrl: 'https://cdn/per-page-override-bg.jpg' }, sortOrder: 0 },
      ])
    );
    const slot = page.slots[0] as { data?: unknown };
    expect(slot.data).toEqual({ backgroundUrl: 'https://cdn/per-page-override-bg.jpg' });
  });

  it('a genuine dataSource still wins over a resolved live-link\'s merged look⊕words on `data`', async () => {
    // The comment above `merged` in preview.ts calls this out by name: "a
    // genuine dataSource array must still win" — this is the one test in the
    // package (builder.test.ts's analogous suite has no equivalent either)
    // that actually drives a slot which is BOTH live-linked (resolved) AND
    // carries a real, populated static dataSource.
    const db = {
      cmsGlobalSection: { findMany: vi.fn().mockResolvedValue([]) },
      cmsSectionPreset: { findMany: vi.fn().mockResolvedValue([{ id: 'preset-1', currentVersionId: 'v1' }]) },
      cmsSectionPresetVersion: { findMany: vi.fn().mockResolvedValue([{ id: 'v1', presetId: 'preset-1', props: { backgroundUrl: 'https://cdn/shared-bg.jpg' } }]) },
    };
    const page = await buildPreviewPageData(
      db,
      makeView([
        {
          slotName: 'hero',
          component: 'hero-feature',
          dataSource: { type: 'static', config: { heading: 'From dataSource' } },
          props: null,
          presetId: 'preset-1',
          content: { subheading: 'Per-page words' },
          sortOrder: 0,
        },
      ])
    );
    const slot = page.slots[0] as { look?: unknown; words?: unknown; data?: unknown };
    // The dataSource result wins on `data`…
    expect(slot.data).toEqual({ heading: 'From dataSource' });
    // …but look/words are still set (the renderer's own resolveSlotRenderProps
    // path is independent of `data` and must still show the current look).
    expect(slot.look).toEqual({ backgroundUrl: 'https://cdn/shared-bg.jpg' });
    expect(slot.words).toEqual({ subheading: 'Per-page words' });
  });
});
