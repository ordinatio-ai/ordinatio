// ===========================================
// TESTS: variation self-describing ID card (design rule 7)
// ===========================================
// Every assertion pins a REAL field a fresh reader relies on — including the
// LIVE page count and the World-A "editing changes N pages" rule. A regression
// that dropped the page count, the master-locked flag, or the created-from-
// master fact turns a test red.
// ===========================================

import { describe, it, expect, vi } from 'vitest';
import { buildVariationIdCard, variationUsageSentence, normalizePageCount } from './variation-id-card';

// #55's 'none' (look:[]) state is exercised against a MOCKED registry, not a
// real section id. Task #103 gave every registered section a genuine shared
// look field (`animation`) — a real, load-bearing rollout, not a regression —
// so as of Task #103 there is no longer any real SECTION_LOOK_WORDS entry
// with `look: []` to point this test at (confirmed: `grep -c "look: \[\]"
// packages/ordinatio-cms/src/templates/look-words.ts` is 0). The `'none'`
// classification branch in sharedLookStateFor is still real, correct, load-
// bearing code (protects a FUTURE section registered with no shared look, and
// keeps the function honest for that case) — it is simply not reachable via
// any CURRENTLY-registered id, so this suite adds ONE synthetic no-look id on
// top of the REAL registry via importOriginal (matching the sibling apps/web
// test files' pattern for the identical problem) rather than fully replacing
// it — so hero-feature and every other id used below still resolve through the
// genuine, unmocked registry and can't silently drift from it.
vi.mock('../templates/look-words', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../templates/look-words')>();
  return {
    ...actual,
    SECTION_LOOK_WORDS: { ...actual.SECTION_LOOK_WORDS, 'mock-no-shared-look': { look: [], words: ['foo'] } },
  };
});

const BASE = {
  id: 'preset_abc',
  name: 'Swift Otter',
  sectionType: 'hero-feature',
  sectionLabel: 'Hero',
  createdAt: new Date('2026-07-22T14:00:00.000Z'),
  usedOnPageCount: 3,
};

describe('buildVariationIdCard', () => {
  it('serializes the full identity with the LIVE page count and World-A editing rule', () => {
    const card = buildVariationIdCard(BASE);
    expect(card).toMatchObject({
      kind: 'cms.variation.id-card',
      id: 'preset_abc',
      name: 'Swift Otter',
      sectionType: 'hero-feature',
      sectionLabel: 'Hero',
      createdFromMaster: true,
      masterLocked: true,
      usedOnPageCount: 3,
      editingChangesPageCount: 3, // World A: editing changes exactly the linked pages
    });
    expect(card.createdAt).toBe('2026-07-22T14:00:00.000Z');
  });

  it('the statement reads the rules off the object: identity, master-fork, live count, World-A, master-locked', () => {
    const s = buildVariationIdCard(BASE).statement;
    expect(s).toContain('I am Swift Otter, a variation of Hero');
    expect(s).toContain('created from the Master on July 22, 2026'); // UTC, deterministic
    expect(s).toContain('Used on 3 pages'); // via the shared variationUsageSentence
    expect(s).toContain('editing it changes those pages');
    expect(s).toContain('Master is a locked reference');
  });

  it('the statement uses the SHARED variationUsageSentence verbatim (one source of truth with the gallery card)', () => {
    const card = buildVariationIdCard(BASE);
    expect(card.statement).toContain(variationUsageSentence(card.usedOnPageCount, BASE.sectionType));
  });

  it('editingChangesPageCount equals the live page count FOR A SHARED-LOOK type (World A) — not a universal invariant after #55', () => {
    // BASE is hero-feature (a shared-look type). This equality holds ONLY for shared
    // looks — a look:[] type is 0, an unknown type is null (both covered below).
    for (const n of [0, 1, 2, 5, 40]) {
      const card = buildVariationIdCard({ ...BASE, usedOnPageCount: n });
      expect(card.sharedLookState).toBe('shared');
      expect(card.editingChangesPageCount).toBe(card.usedOnPageCount);
    }
  });

  it('singular phrasing for exactly one page', () => {
    const card = buildVariationIdCard({ ...BASE, usedOnPageCount: 1 });
    expect(card.statement).toContain('Used on 1 page —');
    expect(card.statement).toContain('editing it changes that page');
    expect(card.statement).not.toContain('1 pages');
  });

  it('an unused variation (0 pages) says editing changes nothing yet — not "0 pages"', () => {
    const card = buildVariationIdCard({ ...BASE, usedOnPageCount: 0 });
    expect(card.usedOnPageCount).toBe(0);
    expect(card.statement).toContain('Not used on any page yet');
    expect(card.statement).toContain('changes nothing until a page uses it');
    expect(card.statement).not.toContain('0 page');
  });

  it('clamps a bad page count to a non-negative FINITE integer (never -1, fractional, NaN, or Infinity pages)', () => {
    expect(buildVariationIdCard({ ...BASE, usedOnPageCount: -4 }).usedOnPageCount).toBe(0);
    expect(buildVariationIdCard({ ...BASE, usedOnPageCount: 2.9 }).usedOnPageCount).toBe(2);
    expect(buildVariationIdCard({ ...BASE, usedOnPageCount: Number.NaN }).usedOnPageCount).toBe(0);
    expect(buildVariationIdCard({ ...BASE, usedOnPageCount: Number.POSITIVE_INFINITY }).usedOnPageCount).toBe(0);
    const s = buildVariationIdCard({ ...BASE, usedOnPageCount: Number.POSITIVE_INFINITY }).statement;
    expect(s).not.toContain('Infinity');
    expect(buildVariationIdCard({ ...BASE, usedOnPageCount: -4 }).statement).not.toContain('-1');
  });

  it('falls back to the sectionType when no human label is given', () => {
    const card = buildVariationIdCard({ ...BASE, sectionLabel: null });
    expect(card.sectionLabel).toBe('hero-feature');
    expect(card.statement).toContain('a variation of hero-feature');
  });

  it('accepts an ISO string date and normalizes createdAt to ISO', () => {
    const card = buildVariationIdCard({ ...BASE, createdAt: '2026-01-05T09:30:00.000Z' });
    expect(card.createdAt).toBe('2026-01-05T09:30:00.000Z');
    expect(card.statement).toContain('January 5, 2026');
  });

  it('degrades gracefully on an unparseable date (createdAt null, no crash, no master-fork lost)', () => {
    const card = buildVariationIdCard({ ...BASE, createdAt: 'not-a-date' });
    expect(card.createdAt).toBeNull();
    expect(card.statement).toContain('created from the Master.'); // no date clause, still forked
    expect(card.createdFromMaster).toBe(true);
  });
});

// #55: a hero-feature variation HAS a shared look (backgroundUrl) so editing it does
// change the pages that live-link it. A look:[] section type shares NO design —
// a "variation" of one is just a named starting point. The ID card must NOT
// promise a shared-look blast radius it can't deliver, or a non-technical owner
// would believe editing it fans a change across their pages when in truth every
// page keeps its own words and nothing moves. As of Task #103, every REAL
// registered section has a shared look (`animation`), so this suite exercises
// the 'none' branch against the mocked 'mock-no-shared-look' entry above rather
// than a real section id — see the mock's own comment for why.
describe('buildVariationIdCard — look:[] section types (#55: no vacuous World-A claim)', () => {
  const NO_LOOK_BASE = { ...BASE, sectionType: 'mock-no-shared-look', sectionLabel: 'Mock Section' };

  it("sharedLookState is 'shared' for a shared-look type (hero-feature) and 'none' for a look:[] type (mocked)", () => {
    expect(buildVariationIdCard(BASE).sharedLookState).toBe('shared');
    expect(buildVariationIdCard(NO_LOOK_BASE).sharedLookState).toBe('none');
  });

  it('editingChangesPageCount is 0 for a look:[] type even when used on many pages (World A is vacuous)', () => {
    const card = buildVariationIdCard({ ...NO_LOOK_BASE, usedOnPageCount: 7 });
    expect(card.usedOnPageCount).toBe(7); // still reports where it's used…
    expect(card.editingChangesPageCount).toBe(0); // …but editing changes nothing
  });

  it('the statement tells the truth: no shared look, editing changes nothing on any page', () => {
    const s = buildVariationIdCard({ ...NO_LOOK_BASE, usedOnPageCount: 7 }).statement;
    expect(s).toContain('This section type has no shared look');
    expect(s).toContain('does NOT change');
    expect(s).toContain('each page keeps its own words');
    // The false shared-look promise must NOT appear.
    expect(s).not.toContain('editing it changes those pages at once');
  });

  it('an unused look:[] variation reads as a named starting point, not a blast radius', () => {
    const s = buildVariationIdCard({ ...NO_LOOK_BASE, usedOnPageCount: 0 }).statement;
    expect(s).toContain('no shared look');
    expect(s).toContain('named starting point');
    expect(s).toContain('changes nothing on any page');
  });

  it('an UNKNOWN section type (absent from SECTION_LOOK_WORDS) makes NO blast-radius claim — struct AND prose both hedge, never a confident "changes nothing"', () => {
    const card = buildVariationIdCard({ ...BASE, sectionType: 'totally-unknown-type', sectionLabel: 'Mystery', usedOnPageCount: 7 });
    // Structured fields carry the third state HONESTLY: the state is 'unknown' and
    // the count is null (no false 0) — a machine consumer (#41) is never handed a
    // confident "changes 0 pages" it can't back.
    expect(card.sharedLookState).toBe('unknown');
    expect(card.editingChangesPageCount).toBeNull();
    // Prose hedges to match — not the confident look:[] "changes nothing on any
    // page" copy (which would be the same over-claim #55 removes, at the unknown edge).
    expect(card.statement).toContain("I can't say how editing this variation affects your pages");
    expect(card.statement).not.toContain('changes nothing on any page');
    expect(card.statement).not.toContain('editing it changes those pages at once');
  });
});

describe('variationUsageSentence (classifies the sectionType itself — no caller-passed state to get wrong)', () => {
  // hero-feature (shared look) and the mocked no-look entry come from the mocked
  // registry above; a garbage id is unregistered against either the real or
  // mocked registry, so it needs no mock of its own.
  const SHARED = 'hero-feature';
  const NO_LOOK = 'mock-no-shared-look';
  const UNREGISTERED = 'totally-unknown-type';

  it('a SHARED-look type gets the third-person World-A phrasing across 0 / 1 / N', () => {
    expect(variationUsageSentence(0, SHARED)).toBe('Not used on any page yet — editing it changes nothing until a page uses it.');
    expect(variationUsageSentence(1, SHARED)).toBe('Used on 1 page — editing it changes that page at once.');
    expect(variationUsageSentence(4, SHARED)).toBe('Used on 4 pages — editing it changes those pages at once.');
  });

  it('normalizes its own page count (bad counts never leak into the sentence)', () => {
    expect(variationUsageSentence(-3, SHARED)).toBe(variationUsageSentence(0, SHARED));
    expect(variationUsageSentence(2.9, SHARED)).toContain('Used on 2 pages');
    expect(variationUsageSentence(Number.POSITIVE_INFINITY, SHARED)).toBe(variationUsageSentence(0, SHARED));
  });

  it('a look:[] type tells the truth across 0 / 1 / N (no World-A promise)', () => {
    expect(variationUsageSentence(0, NO_LOOK)).toContain('named starting point');
    expect(variationUsageSentence(0, NO_LOOK)).toContain('changes nothing on any page');
    expect(variationUsageSentence(1, NO_LOOK)).toContain('does NOT change the page');
    expect(variationUsageSentence(4, NO_LOOK)).toContain('does NOT change the 4 pages');
    expect(variationUsageSentence(4, NO_LOOK)).not.toContain('editing it changes those pages'); // never the shared line
  });

  // THE runtime-safety proof (replaces the old toothless "required param" test):
  // there is no state to pass — and an UNREGISTERED or garbage/empty section id
  // classifies to 'unknown', so it HEDGES. It can never fall through to the #55
  // "editing changes those pages" lie the way an undefined state param once did.
  it('an unregistered / garbage / empty / PROTOTYPE-KEY sectionType hedges — never the #55 shared-look lie', () => {
    // Prototype-family keys ('constructor', '__proto__', 'toString', …) are the
    // classic object-index hole: a bare `REGISTRY[key]` reads a truthy INHERITED
    // value and would misclassify them as a look:[] type ("no shared look, changes
    // nothing") — a confident false claim on an unrecognized type. They MUST hedge.
    for (const badType of [UNREGISTERED, '', '   ', '!!!', 'constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
      for (const n of [0, 1, 5]) {
        const s = variationUsageSentence(n, badType);
        expect(s, `sectionType='${badType}' must hedge`).toContain("I can't say how editing this variation affects your pages");
        expect(s).not.toContain('editing it changes those pages at once'); // no false fan-out
        expect(s).not.toContain('changes nothing on any page');            // no false "safe"
      }
    }
  });

  // Cross-state invariant (the mechanical net matching #55's recurrence history):
  // the World-A "changes those pages at once" clause appears IFF the type is shared.
  it('the shared-look fan-out clause appears ONLY for a shared-look type — never for look:[] or unknown', () => {
    const FANOUT = /changes those pages at once/;
    expect(variationUsageSentence(3, SHARED)).toMatch(FANOUT);
    expect(variationUsageSentence(3, NO_LOOK)).not.toMatch(FANOUT);
    expect(variationUsageSentence(3, UNREGISTERED)).not.toMatch(FANOUT);
  });
});

describe('normalizePageCount', () => {
  it('coerces to a non-negative finite integer', () => {
    expect(normalizePageCount(3)).toBe(3);
    expect(normalizePageCount(2.9)).toBe(2);
    expect(normalizePageCount(-5)).toBe(0);
    expect(normalizePageCount(Number.NaN)).toBe(0);
    expect(normalizePageCount(Number.POSITIVE_INFINITY)).toBe(0);
    expect(normalizePageCount(Number.NEGATIVE_INFINITY)).toBe(0);
  });
});
