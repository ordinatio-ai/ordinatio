// ===========================================
// TESTS: page-building-by-name (design rule 10 + stage 5)
// ===========================================
// The load-bearing safety proof: CONFIRM-DON'T-GUESS + ALL-OR-NOTHING. An unknown
// section OR variation name REFUSES (no slots), a mixed hit/miss REFUSES (no
// partial), and only an all-resolved request yields slots carrying the resolved
// presetIds in order. The pure matchers never fuzzy-auto-pick a near miss.
// ===========================================

import { describe, it, expect } from 'vitest';
import '../templates/presets'; // register the REAL sections so the default listSections() seam is exercised
import type { SectionMeta } from '../templates/types';
import {
  normalizeName,
  matchByName,
  resolveSectionType,
  planPageAssembly,
} from './page-assembly';

const SECTIONS: SectionMeta[] = [
  { id: 'hero-feature', name: 'Hero', description: 'A hero', category: 'hero', expectedDataSource: 'none', requiredProps: [], optionalProps: [] },
  { id: 'gallery-grid', name: 'Gallery', description: 'A gallery', category: 'content', expectedDataSource: 'none', requiredProps: [], optionalProps: [] },
  { id: 'cta-band', name: 'CTA', description: 'A call to action', category: 'hero', expectedDataSource: 'none', requiredProps: [], optionalProps: [] },
];

/** A fake org-scoped preset store: org → sectionType → variations. */
function makeDb(store: Record<string, Record<string, Array<{ id: string; name: string; props: unknown }>>>) {
  return {
    cmsSectionPreset: {
      findMany: async ({ where }: { where: { sectionType: string | { in: string[] }; organizationId: string } }) => {
        const types = typeof where.sectionType === 'string' ? [where.sectionType] : where.sectionType.in;
        return types.flatMap((type) => store[where.organizationId]?.[type] ?? []).map((v) => ({ ...v }));
      },
    },
  };
}

describe('normalizeName', () => {
  it('trims, lowercases, and collapses internal whitespace', () => {
    expect(normalizeName('  Swift   Otter ')).toBe('swift otter');
    expect(normalizeName('HERO')).toBe('hero');
  });
});

describe('matchByName (exact-only, never fuzzy auto-pick)', () => {
  const cands = [{ name: 'Swift Otter' }, { name: 'Calm Heron' }];

  it('matches case/whitespace-insensitively', () => {
    expect(matchByName('  swift  otter ', cands).match).toEqual({ name: 'Swift Otter' });
  });

  it('a near miss does NOT auto-pick — returns match null + suggestions', () => {
    const res = matchByName('Swift Otte', cands); // typo
    expect(res.match).toBeNull();
    expect(res.suggestions).toContain('Swift Otter'); // offered, not applied
  });

  it('an unrelated query still returns suggestions (the full list), never a match', () => {
    const res = matchByName('Wolf', cands);
    expect(res.match).toBeNull();
    expect(res.suggestions.length).toBeGreaterThan(0);
  });

  it('an AMBIGUOUS normalized match (case-variant duplicates) refuses — does NOT auto-pick the first', () => {
    // The DB name unique is case-sensitive, so both can coexist; both normalize
    // to "swift otter". Rule 10: confirm, don't guess which one.
    const res = matchByName('Swift Otter', [{ name: 'Swift Otter' }, { name: 'SWIFT OTTER' }]);
    expect(res.match).toBeNull();
    expect(res.suggestions).toEqual(['Swift Otter', 'SWIFT OTTER']);
  });

  it('#59-5: a WHITESPACE-ONLY query (normalizes to "") refuses CLEANLY — no arbitrary "did you mean" list', () => {
    // Passes the route's Zod min(1) but normalizes to "". The old overlap filter
    // (`includes("")` matches EVERY candidate) would have returned all/first-5 as
    // suggestions — guessing. Now: null match, EMPTY suggestions. Remove the guard
    // and `suggestions` fills with the whole candidate list, turning this red.
    for (const blank of ['   ', '\t', ' \n ', '']) {
      const res = matchByName(blank, cands);
      expect(res.match, `query=${JSON.stringify(blank)}`).toBeNull();
      expect(res.suggestions, `query=${JSON.stringify(blank)}`).toEqual([]);
    }
  });
});

describe('resolveSectionType (by id OR human name)', () => {
  it('resolves by human name (case/space tolerant)', () => {
    expect(resolveSectionType('  hero ', SECTIONS).sectionType).toBe('hero-feature');
  });
  it('resolves by registry id', () => {
    expect(resolveSectionType('gallery-grid', SECTIONS).sectionType).toBe('gallery-grid');
  });
  it('an unknown section refuses with suggestions carrying the id (no guess, actionable)', () => {
    const res = resolveSectionType('heroo', SECTIONS);
    expect(res.sectionType).toBeNull();
    expect(res.suggestions).toContain('Hero (hero-feature)'); // name + id, the exact retry value
  });

  it('an AMBIGUOUS section name (two distinct sections share a human name) refuses — no first-pick', () => {
    const dupes: SectionMeta[] = [
      { id: 'hero-a', name: 'Hero', description: '', category: 'hero', expectedDataSource: 'none', requiredProps: [], optionalProps: [] },
      { id: 'hero-b', name: 'Hero', description: '', category: 'hero', expectedDataSource: 'none', requiredProps: [], optionalProps: [] },
    ];
    const res = resolveSectionType('Hero', dupes);
    expect(res.sectionType).toBeNull();
    // Suggestions carry the id so the owner can actually disambiguate (not a loop).
    expect(res.suggestions).toEqual(['Hero (hero-a)', 'Hero (hero-b)']);
  });

  it('#59-5: a WHITESPACE-ONLY section word refuses CLEANLY — no arbitrary section suggestions', () => {
    for (const blank of ['   ', '\t', '']) {
      const res = resolveSectionType(blank, SECTIONS);
      expect(res.sectionType, `query=${JSON.stringify(blank)}`).toBeNull();
      expect(res.suggestions, `query=${JSON.stringify(blank)}`).toEqual([]);
    }
  });
});

describe('planPageAssembly — CONFIRM-DON\'T-GUESS + ALL-OR-NOTHING', () => {
  const db = makeDb({
    'org-1': {
      'hero-feature': [{ id: 'preset-otter', name: 'Swift Otter', props: { backgroundUrl: 'blue', heading: 'Hi' } }],
      'gallery-grid': [{ id: 'preset-heron', name: 'Calm Heron', props: { items: [] } }],
      'cta-band': [{ id: 'preset-cta', name: 'Bold Fox', props: { label: 'Go' } }],
    },
  });

  it('all-resolved → ok, slots carry the resolved presetIds IN ORDER with seeded words', async () => {
    const plan = await planPageAssembly(db, 'org-1', [
      { section: 'hero', variationName: 'Swift Otter' },
      { section: 'Gallery', variationName: 'Calm Heron' },
      { section: 'CTA', variationName: 'Bold Fox' },
    ], SECTIONS);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.slots.map((s) => s.presetId)).toEqual(['preset-otter', 'preset-heron', 'preset-cta']);
    expect(plan.slots.map((s) => s.sectionType)).toEqual(['hero-feature', 'gallery-grid', 'cta-band']);
    expect(plan.slots.map((s) => s.sortOrder)).toEqual([0, 1, 2]);
    // #53b — the LOOK/WORDS split is REAL, not a pseudocode "is an object": for
    // hero-feature, backgroundUrl is a LOOK key and heading is a WORD. Only the
    // WORDS are seeded into the page (content); the LOOK stays on the variation
    // (World A). Seeding the full props would let a stale baked-in backgroundUrl
    // silently OVERRIDE the live look at render (mergeLookWords: words win) — so
    // this asserts the exclusion in both directions.
    expect(plan.slots[0].words).toEqual({ heading: 'Hi' });        // WORD kept, no backgroundUrl
    expect(plan.slots[0].words).not.toHaveProperty('backgroundUrl');
    expect(plan.slots[0].look).toEqual({ backgroundUrl: 'blue' }); // LOOK holds the design key
    expect(plan.slots[0].variationName).toBe('Swift Otter'); // canonical stored name echoed
  });

  it('#59-2: look and words are DISJOINT on every slot — the persist-safety invariant (a design key can never ride into content)', async () => {
    // `look` is informational and MUST NEVER be persisted onto the slot; only
    // `words` is seeded into slot.content. The load-bearing guarantee that makes
    // that safe is that the two are DISJOINT — so even if a caller mistakenly
    // spread `words` onto the page, no design key could travel with it. Pin it
    // for every produced slot, not just the hero.
    const plan = await planPageAssembly(db, 'org-1', [
      { section: 'hero', variationName: 'Swift Otter' },
      { section: 'Gallery', variationName: 'Calm Heron' },
      { section: 'CTA', variationName: 'Bold Fox' },
    ], SECTIONS);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    for (const slot of plan.slots) {
      const lookKeys = Object.keys(slot.look);
      const wordKeys = new Set(Object.keys(slot.words));
      const overlap = lookKeys.filter((k) => wordKeys.has(k));
      expect(overlap, `slot ${slot.sectionType} leaks design key(s) into words`).toEqual([]);
    }
  });

  it('#59-5: a WHITESPACE-ONLY variation name refuses the whole plan CLEANLY (empty suggestions, no arbitrary guess)', async () => {
    const plan = await planPageAssembly(db, 'org-1', [
      { section: 'hero', variationName: '   ' },
    ], SECTIONS);
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.refusals).toHaveLength(1);
    expect(plan.refusals[0]).toMatchObject({ index: 0, kind: 'variation', query: '   ', suggestions: [] });
  });

  it('an unknown SECTION name REFUSES the whole plan — no slots (all-or-nothing)', async () => {
    const plan = await planPageAssembly(db, 'org-1', [
      { section: 'Herooo', variationName: 'Swift Otter' },
    ], SECTIONS);
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.refusals).toHaveLength(1);
    expect(plan.refusals[0]).toMatchObject({ index: 0, kind: 'section', query: 'Herooo' });
    expect(plan.refusals[0].suggestions).toContain('Hero (hero-feature)'); // actionable: name + id
  });

  it('an unknown VARIATION name REFUSES with the org\'s real variations as suggestions', async () => {
    const plan = await planPageAssembly(db, 'org-1', [
      { section: 'hero', variationName: 'Nimble Wolf' }, // not a variation
    ], SECTIONS);
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.refusals[0]).toMatchObject({ index: 0, kind: 'variation', query: 'Nimble Wolf' });
    expect(plan.refusals[0].suggestions).toContain('Swift Otter');
  });

  it('a MIXED hit + miss REFUSES entirely — the resolved item is NOT returned (no partial page)', async () => {
    const plan = await planPageAssembly(db, 'org-1', [
      { section: 'hero', variationName: 'Swift Otter' }, // hit
      { section: 'gallery', variationName: 'Ghost Variation' }, // miss
    ], SECTIONS);
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    // The whole thing refuses; the plan carries NO slots at all.
    expect(plan).not.toHaveProperty('slots');
    expect(plan.refusals).toHaveLength(1);
    expect(plan.refusals[0].index).toBe(1); // the second (miss) item
  });

  it('collects EVERY miss at once so the owner sees all questions together', async () => {
    const plan = await planPageAssembly(db, 'org-1', [
      { section: 'Nope', variationName: 'Swift Otter' },
      { section: 'hero', variationName: 'Also Nope' },
    ], SECTIONS);
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.refusals.map((r) => r.kind)).toEqual(['section', 'variation']);
    expect(plan.refusals.map((r) => r.index)).toEqual([0, 1]);
  });

  it('is ORG-SCOPED — the SAME variation name in two orgs resolves to the QUERYING org\'s preset', async () => {
    // Both orgs have a "Swift Otter" hero, with DIFFERENT preset ids. Each org
    // must resolve to ITS OWN — never leak the other org's preset.
    const twoOrg = makeDb({
      'org-1': { 'hero-feature': [{ id: 'otter-ORG1', name: 'Swift Otter', props: {} }] },
      'org-2': { 'hero-feature': [{ id: 'otter-ORG2', name: 'Swift Otter', props: {} }] },
    });
    const p1 = await planPageAssembly(twoOrg, 'org-1', [{ section: 'hero', variationName: 'Swift Otter' }], SECTIONS);
    const p2 = await planPageAssembly(twoOrg, 'org-2', [{ section: 'hero', variationName: 'Swift Otter' }], SECTIONS);
    expect(p1.ok && p1.slots[0].presetId).toBe('otter-ORG1');
    expect(p2.ok && p2.slots[0].presetId).toBe('otter-ORG2');
  });

  it('a variation that exists only in another org does NOT resolve here (refuses)', async () => {
    const plan = await planPageAssembly(db, 'org-2', [ // org-2 has no variations in the store
      { section: 'hero', variationName: 'Swift Otter' },
    ], SECTIONS);
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.refusals[0].kind).toBe('variation'); // section resolves; the name doesn't, cross-org
  });

  it('a section that resolves but has ZERO variations refuses (kind variation) — never a half-build', async () => {
    const emptyOrg = makeDb({ 'org-1': { 'hero-feature': [] } });
    const plan = await planPageAssembly(emptyOrg, 'org-1', [{ section: 'hero', variationName: 'Swift Otter' }], SECTIONS);
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.refusals[0].kind).toBe('variation');
  });

  it('an EMPTY items list is a trivially-empty plan (ok, zero slots) — the route enforces min-1, not the engine', async () => {
    const plan = await planPageAssembly(db, 'org-1', [], SECTIONS);
    expect(plan).toEqual({ ok: true, slots: [] });
  });

  it('fetches each section type\'s variations at most once even when reused', async () => {
    let calls = 0;
    const countingDb = {
      cmsSectionPreset: {
        findMany: async (args: { where: { sectionType: string; organizationId: string } }) => {
          calls++;
          return (db.cmsSectionPreset.findMany as typeof countingDb.cmsSectionPreset.findMany)(args);
        },
      },
    };
    const plan = await planPageAssembly(countingDb, 'org-1', [
      { section: 'hero', variationName: 'Swift Otter' },
      { section: 'Hero', variationName: 'Swift Otter' }, // same type again
    ], SECTIONS);
    expect(plan.ok).toBe(true);
    expect(calls).toBe(1); // cached — one fetch for hero-feature
  });
});

// The route calls planPageAssembly with NO `sections` arg → the real listSections()
// default. These cross that engine→registry seam (the unit tests inject SECTIONS).
describe('planPageAssembly — INTEGRATION with the real section registry (default listSections())', () => {
  it('resolves a REAL registered section id ("hero-feature") through the default registry seam', async () => {
    const realDb = makeDb({ 'org-1': { 'hero-feature': [{ id: 'preset-real', name: 'Swift Otter', props: { heading: 'Hi' } }] } });
    // No SECTIONS argument — uses the live listSections() the route relies on.
    const plan = await planPageAssembly(realDb, 'org-1', [{ section: 'hero-feature', variationName: 'Swift Otter' }]);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.slots[0].sectionType).toBe('hero-feature'); // the real registry resolved it
    expect(plan.slots[0].presetId).toBe('preset-real');
  });

  it('refuses a section id absent from the REAL registry (confirm-don\'t-guess through the real seam)', async () => {
    const realDb = makeDb({ 'org-1': {} });
    const plan = await planPageAssembly(realDb, 'org-1', [{ section: 'definitely-not-a-real-section', variationName: 'X' }]);
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.refusals[0].kind).toBe('section');
  });
});
