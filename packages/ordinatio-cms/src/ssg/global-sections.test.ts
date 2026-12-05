// ===========================================
// TESTS: sitewide global sections engine
// ===========================================
// mergeGlobalSections (pure merge contract) and
// fetchGlobalSections (org scoping, delegate
// guard + warn-once-per-client, CMS_238).
// ===========================================

import { describe, it, expect, vi } from 'vitest';
import {
  mergeGlobalSections,
  mergeGlobalSectionComponents,
  fetchGlobalSections,
  GLOBAL_SECTION_KEYS,
  type GlobalSectionRecord,
  type PageSlot,
} from './global-sections';

const ownSlots: PageSlot[] = [
  { name: 'hero', component: 'clip-reveal-hero', data: null, props: { baseImageUrl: 'x.jpg' }, sortOrder: 0 },
  { name: 'story', component: 'text-asset', data: null, props: { body: '<p>hi</p>' }, sortOrder: 1 },
];

describe('GLOBAL_SECTION_KEYS', () => {
  it('is exactly navigation and footer', () => {
    expect(GLOBAL_SECTION_KEYS).toEqual(['navigation', 'footer']);
  });
});

describe('mergeGlobalSections', () => {
  it('returns value-equal slots when no global sections exist (fresh objects, renumbered)', () => {
    const result = mergeGlobalSections(ownSlots, []);
    // ownSlots is already sequentially numbered, so renumbering is a no-op
    // here — value equality holds; the gappy-input case is pinned below.
    expect(result).toEqual(ownSlots);
  });

  it('prepends navigation and appends footer around the page\'s own slots', () => {
    const globals: GlobalSectionRecord[] = [
      { key: 'navigation', component: 'navigation', props: { siteName: 'Example Studio' } },
      { key: 'footer', component: 'footer', props: { siteName: 'Example Studio', copyright: '© 2026' } },
    ];
    const result = mergeGlobalSections(ownSlots, globals);
    expect(result.map(s => s.name)).toEqual(['navigation', 'hero', 'story', 'footer']);
    expect(result[0].component).toBe('navigation');
    expect(result[0].props).toEqual({ siteName: 'Example Studio' });
    expect(result.at(-1)!.component).toBe('footer');
    expect(result.at(-1)!.props).toEqual({ siteName: 'Example Studio', copyright: '© 2026' });
  });

  it('injects only the global keys that have a row — footer only', () => {
    const globals: GlobalSectionRecord[] = [
      { key: 'footer', component: 'footer', props: { siteName: 'Example Studio' } },
    ];
    const result = mergeGlobalSections(ownSlots, globals);
    expect(result.map(s => s.name)).toEqual(['hero', 'story', 'footer']);
  });

  it('drops a per-view slot sharing a global key\'s name in favor of the global one', () => {
    const slotsWithStaleFooter: PageSlot[] = [
      ...ownSlots,
      { name: 'footer', component: 'footer', data: null, props: { siteName: 'Stale Per-Page Copy' }, sortOrder: 2 },
    ];
    const globals: GlobalSectionRecord[] = [
      { key: 'footer', component: 'footer', props: { siteName: 'Sitewide Footer' } },
    ];
    const result = mergeGlobalSections(slotsWithStaleFooter, globals);
    const footers = result.filter(s => s.name === 'footer');
    expect(footers).toHaveLength(1);
    expect(footers[0].props).toEqual({ siteName: 'Sitewide Footer' });
  });

  it('places navigation first even if it appears mid-array in global rows', () => {
    const globals: GlobalSectionRecord[] = [
      { key: 'footer', component: 'footer', props: {} },
      { key: 'navigation', component: 'navigation', props: {} },
    ];
    const result = mergeGlobalSections(ownSlots, globals);
    expect(result[0].name).toBe('navigation');
    expect(result.at(-1)!.name).toBe('footer');
  });

  it('ignores rows with unknown keys — only navigation and footer may be sitewide', () => {
    const result = mergeGlobalSections(ownSlots, [
      { key: 'sidebar', component: 'sidebar', props: {} },
    ]);
    expect(result.map(s => s.name)).toEqual(['hero', 'story']);
  });

  it('renumbers sortOrder sequentially across the merged result', () => {
    const gappy: PageSlot[] = [
      { ...ownSlots[0], sortOrder: 5 },
      { ...ownSlots[1], sortOrder: 9 },
    ];
    const result = mergeGlobalSections(gappy, [
      { key: 'navigation', component: 'navigation', props: {} },
      { key: 'footer', component: 'footer', props: {} },
    ]);
    expect(result.map(s => s.sortOrder)).toEqual([0, 1, 2, 3]);
    // Same convention on the no-globals path — one output numbering, never two.
    expect(mergeGlobalSections(gappy, []).map(s => s.sortOrder)).toEqual([0, 1]);
  });

  it('always returns new slot objects — never aliases the input on any path', () => {
    const emptyPath = mergeGlobalSections(ownSlots, []);
    expect(emptyPath).not.toBe(ownSlots);
    expect(emptyPath[0]).not.toBe(ownSlots[0]);
    // Shallow on purpose (see JSDoc): slot objects are fresh, nested refs shared.
    expect(emptyPath[0].props).toBe(ownSlots[0].props);
    const mergePath = mergeGlobalSections(ownSlots, [
      { key: 'footer', component: 'footer', props: {} },
    ]);
    expect(mergePath).not.toBe(ownSlots);
    expect(mergePath[0]).not.toBe(ownSlots[0]);
  });

  it('when two rows share a key, the last row wins', () => {
    const result = mergeGlobalSections(ownSlots, [
      { key: 'footer', component: 'footer', props: { siteName: 'First' } },
      { key: 'footer', component: 'footer', props: { siteName: 'Second' } },
    ]);
    const footers = result.filter(s => s.name === 'footer');
    expect(footers).toHaveLength(1);
    expect(footers[0].props).toEqual({ siteName: 'Second' });
  });
});

describe('fetchGlobalSections', () => {
  it('queries with the given organizationId and maps rows to records — extra DB columns stripped', async () => {
    const findMany = vi.fn().mockResolvedValue([
      { key: 'footer', component: 'footer-columns', props: { c: '©' }, id: 'row-1', organizationId: 'org-x' },
    ]);
    const result = await fetchGlobalSections({ cmsGlobalSection: { findMany } }, 'org-x');
    expect(findMany).toHaveBeenCalledWith({ where: { organizationId: 'org-x' }, orderBy: { updatedAt: 'asc' } });
    expect(result).toEqual([{ key: 'footer', component: 'footer-columns', props: { c: '©' } }]);
  });

  it('wraps a failing CmsGlobalSection query in ModuleError CMS_238', async () => {
    const prisma = { cmsGlobalSection: { findMany: vi.fn().mockRejectedValue(new Error('relation does not exist')) } };
    await expect(fetchGlobalSections(prisma, '')).rejects.toMatchObject({
      code: 'CMS_238',
      ref: expect.stringMatching(/^CMS_238-\d{8}T\d{6}$/),
      context: { error: 'relation does not exist', organizationId: '' },
      diagnosis: expect.arrayContaining([
        'Read the underlying Prisma error — context.error — connection refused / relation does not exist / permission denied',
      ]),
    });
  });

  it('organizationId is a required parameter — no silent default scope', () => {
    // Function.length counts parameters before the first default: a
    // reintroduced `organizationId = ''` drops this to 1.
    expect(fetchGlobalSections.length).toBe(2);
  });

  it('a Prisma client without the cmsGlobalSection delegate returns [] and warns once per client', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const clientA = {};
      expect(await fetchGlobalSections(clientA, '')).toEqual([]);
      expect(await fetchGlobalSections(clientA, '')).toEqual([]);
      expect(warn).toHaveBeenCalledTimes(1); // same client: exactly once
      expect(warn.mock.calls[0][0]).toContain('[@ordinatio/cms] CmsGlobalSection model not found');
      expect(await fetchGlobalSections({}, '')).toEqual([]);
      expect(warn).toHaveBeenCalledTimes(2); // distinct client: its own warning
    } finally {
      warn.mockRestore();
    }
  });
});

describe('mergeGlobalSectionComponents', () => {
  const navGlobal: GlobalSectionRecord = { key: 'navigation', component: 'navigation', props: null };
  const footerGlobal: GlobalSectionRecord = { key: 'footer', component: 'footer', props: null };

  it('returns the own components unchanged when no globals exist', () => {
    expect(mergeGlobalSectionComponents(['hero-split', 'faq'], [])).toEqual(['hero-split', 'faq']);
  });

  it('prepends a live navigation and appends a live footer, around the page\'s own (already nav/footer-free) components', () => {
    expect(mergeGlobalSectionComponents(['hero-split', 'faq'], [navGlobal, footerGlobal])).toEqual([
      'navigation', 'hero-split', 'faq', 'footer',
    ]);
  });

  it('only navigation present: prepends it, no footer appended', () => {
    expect(mergeGlobalSectionComponents(['hero-split'], [navGlobal])).toEqual(['navigation', 'hero-split']);
  });

  // Independent review (Rule 16 — enumerate every member, not a
  // description of it): every prior case above exercises navigation's own
  // branch either alone or alongside footer — footer's structurally
  // symmetric branch (append-at-end, drop-stale-copy) had never been
  // exercised in isolation, even though it could independently regress
  // without any of the navigation-covering tests catching it.
  it('only footer present, no navigation: appends it, nothing prepended', () => {
    expect(mergeGlobalSectionComponents(['hero-split'], [footerGlobal])).toEqual(['hero-split', 'footer']);
  });

  it('a stale per-page FOOTER (not navigation) is dropped and re-anchored to the end — the footer-side mirror of the navigation dedup case above', () => {
    expect(mergeGlobalSectionComponents(['hero-split', 'footer', 'faq'], [footerGlobal])).toEqual([
      'hero-split', 'faq', 'footer',
    ]);
  });

  it('the page STILL has its own stale per-page navigation component (mid-migration state) — the global one supersedes it at the FRONT, the stale copy is dropped, not duplicated', () => {
    expect(mergeGlobalSectionComponents(['navigation', 'hero-split', 'footer'], [navGlobal, footerGlobal])).toEqual([
      'navigation', 'hero-split', 'footer',
    ]);
  });

  it('a stale per-page nav sitting in the MIDDLE of the list (already out of position) still gets dropped and re-anchored to the front — not left duplicated or orphaned in place', () => {
    expect(mergeGlobalSectionComponents(['hero-split', 'navigation', 'faq'], [navGlobal])).toEqual([
      'navigation', 'hero-split', 'faq',
    ]);
  });

  it('a global section whose component differs from the literal key name (e.g. a custom nav component) still supersedes by component value, not by key', () => {
    const customNav: GlobalSectionRecord = { key: 'navigation', component: 'navigation-minimal', props: null };
    expect(mergeGlobalSectionComponents(['navigation-minimal', 'hero-split'], [customNav])).toEqual([
      'navigation-minimal', 'hero-split',
    ]);
  });
});
