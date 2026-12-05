// ===========================================
// TESTS: Whole-page structural match (Batch 11, Task #142)
// ===========================================
// Proves the pure compareSlotsToTemplate() predicate: presence, order, and
// component-identity of required sections — and, just as important, proves
// what it does NOT flag (extra/optional sections, duplicates, slotName-only
// differences) so a future edit can't silently widen the lock past "required
// floor, not ceiling."
// ===========================================

import { describe, it, expect } from 'vitest';
import {
  compareSlotsToTemplate,
  describeStructuralViolations,
  classifyAgainstTemplates,
} from './template-structure-match';
import type { TemplateDefinition } from './types';

function makeTemplate(
  defaultSections: TemplateDefinition['defaultSections'],
): TemplateDefinition {
  return {
    id: 'test-template',
    name: 'Test Template',
    description: 'A template for structural-match tests.',
    category: 'landing',
    collection: 'test-collection',
    defaultSections,
    defaultTheme: {
      colors: {
        primary: '#000',
        secondary: '#000',
        accent: '#000',
        background: '#fff',
        surface: '#fff',
        text: '#000',
        textMuted: '#555',
      },
      typography: { headingFont: 'sans', bodyFont: 'sans', baseSize: '16px', scale: 1.25 },
      spacing: { sectionPadding: '4rem', containerMax: '1200px', borderRadius: '8px' },
      effects: { frosted: false, parallax: false, scrollReveal: false },
    },
    gallery: {
      thumbnailSvg: '<svg></svg>',
      tagline: 'test',
      tags: [],
      includedSections: [],
      suggestedColorSchemes: [],
    },
    documentWrapper: (content) => content,
  };
}

const HUB_LIKE = makeTemplate([
  { slotName: 'hero', component: 'hero-feature', expectedDataSource: 'static', required: true },
  { slotName: 'overview', component: 'dark-editorial-split', expectedDataSource: 'static', required: true },
  { slotName: 'faq', component: 'faq-feature', expectedDataSource: 'static', required: true },
  { slotName: 'extra-panel', component: 'text-blocks', expectedDataSource: 'static', required: false },
]);

describe('compareSlotsToTemplate', () => {
  it('matches when every required component is present in order', () => {
    const result = compareSlotsToTemplate(['hero-feature', 'dark-editorial-split', 'faq-feature'], HUB_LIKE);
    expect(result).toEqual({ matches: true, violations: [] });
  });

  it('matches when required components are present in order WITH extra non-required sections interspersed', () => {
    const result = compareSlotsToTemplate(
      ['hero-feature', 'about-story', 'dark-editorial-split', 'faq-feature', 'next-steps-grid'],
      HUB_LIKE,
    );
    expect(result.matches).toBe(true);
    expect(result.violations).toEqual([]);
  });

  it('reports missing-required for a required component entirely absent', () => {
    const result = compareSlotsToTemplate(['hero-feature', 'faq-feature'], HUB_LIKE);
    expect(result.matches).toBe(false);
    expect(result.violations).toEqual([
      { type: 'missing-required', slotName: 'overview', component: 'dark-editorial-split' },
    ]);
  });

  it('reports a separate missing-required violation for each absent required component', () => {
    const result = compareSlotsToTemplate(['faq-feature'], HUB_LIKE);
    expect(result.matches).toBe(false);
    expect(result.violations).toEqual([
      { type: 'missing-required', slotName: 'hero', component: 'hero-feature' },
      { type: 'missing-required', slotName: 'overview', component: 'dark-editorial-split' },
    ]);
  });

  it('reports out-of-order when required components are all present but in the wrong relative order', () => {
    // faq-feature (required last) sits BEFORE hero-feature and dark-editorial-split
    // (required first/second) — faq jumping the queue is the violation.
    const result = compareSlotsToTemplate(['faq-feature', 'hero-feature', 'dark-editorial-split'], HUB_LIKE);
    expect(result.matches).toBe(false);
    expect(result.violations).toEqual([
      { type: 'out-of-order', component: 'faq-feature', expectedAfter: 'dark-editorial-split' },
    ]);
  });

  it('does NOT flag a required section missing from one place but present via its first occurrence (duplicate components)', () => {
    // 'hero-feature' appears twice; the predicate uses the FIRST occurrence —
    // a floor check, not an exact-count check (documented scope limit).
    const result = compareSlotsToTemplate(['hero-feature', 'hero-feature', 'dark-editorial-split', 'faq-feature'], HUB_LIKE);
    expect(result.matches).toBe(true);
  });

  it('DOES flag a fresh violation when a NEW duplicate of an already-required component lands at an earlier position than another required section it must follow (Task #144 cycle 3/4 — the real POST-guard scenario, not mocked)', () => {
    // Contrast with the test above: here the SAME component — faq-feature —
    // already satisfies its own requirement via its real, later occurrence.
    // The page CONFORMS before any addition. Adding a brand-new duplicate
    // of faq-feature at the very front (the exact shape AddSlotSchema permits
    // — no uniqueness constraint on `component`, and an earlier sortOrder is
    // ordinary user input) makes indexOf() resolve faq-feature's position to
    // the NEW, earlier instance — a genuinely fresh out-of-order violation
    // that did not exist in the pre-addition list. This is the exact
    // algorithmic proof apps/web's route.test.ts cites for the live POST
    // guard's own "refuses adding a DUPLICATE..." test (which mocks the
    // throw) — this test proves the underlying claim for real, against the
    // real predicate, not a mock.
    const before = compareSlotsToTemplate(['hero-feature', 'dark-editorial-split', 'faq-feature'], HUB_LIKE);
    expect(before).toEqual({ matches: true, violations: [] });

    const afterAddingEarlyDuplicate = compareSlotsToTemplate(
      ['faq-feature', 'hero-feature', 'dark-editorial-split', 'faq-feature'],
      HUB_LIKE,
    );
    expect(afterAddingEarlyDuplicate.matches).toBe(false);
    expect(afterAddingEarlyDuplicate.violations).toEqual([
      { type: 'out-of-order', component: 'faq-feature', expectedAfter: 'dark-editorial-split' },
    ]);
  });

  it('never flags an optional (required: false) section for presence, absence, or position', () => {
    const withoutOptional = compareSlotsToTemplate(['hero-feature', 'dark-editorial-split', 'faq-feature'], HUB_LIKE);
    const withOptionalFirst = compareSlotsToTemplate(
      ['text-blocks', 'hero-feature', 'dark-editorial-split', 'faq-feature'],
      HUB_LIKE,
    );
    const withOptionalLast = compareSlotsToTemplate(
      ['hero-feature', 'dark-editorial-split', 'faq-feature', 'text-blocks'],
      HUB_LIKE,
    );
    expect(withoutOptional.matches).toBe(true);
    expect(withOptionalFirst.matches).toBe(true);
    expect(withOptionalLast.matches).toBe(true);
  });

  it('ignores slotName entirely for matching — identity is by component only', () => {
    // A template whose required slotName differs from what a real page might
    // use internally still matches purely on component identity.
    const template = makeTemplate([
      { slotName: 'totally-different-label', component: 'hero-feature', expectedDataSource: 'static', required: true },
    ]);
    const result = compareSlotsToTemplate(['hero-feature'], template);
    expect(result.matches).toBe(true);
  });

  it('matches an empty required list against any actual slot list', () => {
    const noRequirements = makeTemplate([
      { slotName: 'optional-only', component: 'text-blocks', expectedDataSource: 'static', required: false },
    ]);
    expect(compareSlotsToTemplate([], noRequirements).matches).toBe(true);
    expect(compareSlotsToTemplate(['anything', 'at-all'], noRequirements).matches).toBe(true);
  });

  it('a component required TWICE in one template is treated as ONE requirement — no spurious violation, correct missing-required when genuinely absent', () => {
    // Found by independent review (WorldClass round 1): without dedup, both
    // 'hero-feature' entries resolved to the SAME actualComponents.indexOf()
    // result, which fed a nonsensical "hero-feature appears before hero-feature"
    // out-of-order violation instead of a correct pass or an honest report.
    const duplicateRequired = makeTemplate([
      { slotName: 'hero', component: 'hero-feature', expectedDataSource: 'static', required: true },
      { slotName: 'overview', component: 'dark-editorial-split', expectedDataSource: 'static', required: true },
      { slotName: 'hero-again', component: 'hero-feature', expectedDataSource: 'static', required: true },
    ]);
    // Present once — the single requirement is satisfied, no violations at all.
    const present = compareSlotsToTemplate(['hero-feature', 'dark-editorial-split'], duplicateRequired);
    expect(present).toEqual({ matches: true, violations: [] });

    // Genuinely absent — a real, honest missing-required report, not a
    // nonsensical ordering claim.
    const absent = compareSlotsToTemplate(['dark-editorial-split'], duplicateRequired);
    expect(absent.matches).toBe(false);
    expect(absent.violations).toEqual([
      { type: 'missing-required', slotName: 'hero', component: 'hero-feature' },
    ]);
  });

  it('flags every required section genuinely out of place relative to the best-ordered baseline, not just its immediate adjacent predecessor', () => {
    // Found by independent review (WorldClass round 1): an adjacent-pair-only
    // comparison only ever checks each present entry against the one right
    // before it. With required order A,B,C,D and actual positions
    // B=10,C=1,D=2, an adjacent check flags C (1<10) but then compares D(2)
    // only to C(1) — 2>1, so D looks "in order" even though it's equally out
    // of place relative to B(10), the real violating baseline. A violating
    // entry must not update the running "best ordered so far" marker, or
    // later genuinely-misplaced entries hide behind it.
    const fourRequired = makeTemplate([
      { slotName: 'a', component: 'section-a', expectedDataSource: 'static', required: true },
      { slotName: 'b', component: 'section-b', expectedDataSource: 'static', required: true },
      { slotName: 'c', component: 'section-c', expectedDataSource: 'static', required: true },
      { slotName: 'd', component: 'section-d', expectedDataSource: 'static', required: true },
    ]);
    // Actual order: section-a(0), section-c(1), section-d(2), ..., section-b(10).
    const actual = ['section-a', 'section-c', 'section-d', ...Array(7).fill('filler'), 'section-b'];
    const result = compareSlotsToTemplate(actual, fourRequired);
    expect(result.matches).toBe(false);
    expect(result.violations).toEqual([
      { type: 'out-of-order', component: 'section-c', expectedAfter: 'section-b' },
      { type: 'out-of-order', component: 'section-d', expectedAfter: 'section-b' },
    ]);
  });

  it('reports BOTH a missing-required and an out-of-order violation in the same call, missing-required first — the documented ordering contract', () => {
    // dark-editorial-split (overview) is missing entirely; faq-feature is
    // present but before hero-feature, which it must follow.
    const result = compareSlotsToTemplate(['faq-feature', 'hero-feature'], HUB_LIKE);
    expect(result.matches).toBe(false);
    expect(result.violations).toEqual([
      { type: 'missing-required', slotName: 'overview', component: 'dark-editorial-split' },
      { type: 'out-of-order', component: 'faq-feature', expectedAfter: 'hero-feature' },
    ]);
  });
});

describe('classifyAgainstTemplates', () => {
  const SPOKE_LIKE = makeTemplate([
    { slotName: 'hero', component: 'image-header', expectedDataSource: 'static', required: true },
    { slotName: 'story', component: 'about-story', expectedDataSource: 'static', required: true },
  ]);
  SPOKE_LIKE.id = 'spoke-like';

  const ZERO_REQUIRED = makeTemplate([
    { slotName: 'optional-only', component: 'text-blocks', expectedDataSource: 'static', required: false },
  ]);
  ZERO_REQUIRED.id = 'zero-required';

  it('returns a single exact match when exactly one candidate template matches', () => {
    const result = classifyAgainstTemplates(
      ['hero-feature', 'dark-editorial-split', 'faq-feature'],
      [HUB_LIKE, SPOKE_LIKE],
    );
    expect(result).toEqual({ exactMatches: ['test-template'], closestTemplateId: null, closestViolations: [] });
  });

  it('returns multiple exact matches when more than one candidate template matches (ambiguous)', () => {
    const identicalTemplate = makeTemplate(HUB_LIKE.defaultSections);
    identicalTemplate.id = 'hub-like-duplicate';
    const result = classifyAgainstTemplates(
      ['hero-feature', 'dark-editorial-split', 'faq-feature'],
      [HUB_LIKE, identicalTemplate],
    );
    expect(result.exactMatches.sort()).toEqual(['hub-like-duplicate', 'test-template'].sort());
    expect(result.closestTemplateId).toBeNull();
  });

  it('returns the closest (fewest-violations) template and its violations when nothing matches exactly', () => {
    const result = classifyAgainstTemplates(['image-header'], [HUB_LIKE, SPOKE_LIKE]);
    // 'image-header' satisfies none of HUB_LIKE's 3 required sections (3
    // violations) but satisfies SPOKE_LIKE's 'hero' requirement, leaving only
    // 'story' missing (1 violation) — SPOKE_LIKE is strictly closer.
    expect(result.exactMatches).toEqual([]);
    expect(result.closestTemplateId).toBe('spoke-like');
    expect(result.closestViolations).toEqual([
      'Required section "story" (component "about-story") is missing.',
    ]);
  });

  it('excludes a zero-required-section template from candidacy entirely — it never counts as a match', () => {
    // Found by independent review (WorldClass round 1): an empty required
    // list matches ANY actual sequence by compareSlotsToTemplate's own
    // honest, documented behavior — counting that template as a real
    // "exact match" here would make every real page ambiguous.
    const result = classifyAgainstTemplates(['hero-feature', 'dark-editorial-split', 'faq-feature'], [HUB_LIKE, ZERO_REQUIRED]);
    expect(result.exactMatches).toEqual(['test-template']);
  });

  it('returns no exact matches and no closest template when the only candidate is excluded for having zero required sections', () => {
    const result = classifyAgainstTemplates(['anything'], [ZERO_REQUIRED]);
    expect(result).toEqual({ exactMatches: [], closestTemplateId: null, closestViolations: [] });
  });

  it('returns no exact matches and no closest template when given zero candidate templates', () => {
    const result = classifyAgainstTemplates(['anything'], []);
    expect(result).toEqual({ exactMatches: [], closestTemplateId: null, closestViolations: [] });
  });
});

describe('describeStructuralViolations', () => {
  it('renders a missing-required violation as a plain-language sentence naming the slot and component', () => {
    const lines = describeStructuralViolations([
      { type: 'missing-required', slotName: 'overview', component: 'dark-editorial-split' },
    ]);
    expect(lines).toEqual([
      'Required section "overview" (component "dark-editorial-split") is missing.',
    ]);
  });

  it('renders an out-of-order violation as a plain-language sentence naming both components', () => {
    const lines = describeStructuralViolations([
      { type: 'out-of-order', component: 'dark-editorial-split', expectedAfter: 'faq-feature' },
    ]);
    expect(lines).toEqual([
      'Required section "dark-editorial-split" appears before "faq-feature", which the template requires it to follow.',
    ]);
  });

  it('renders zero lines for zero violations', () => {
    expect(describeStructuralViolations([])).toEqual([]);
  });
});
