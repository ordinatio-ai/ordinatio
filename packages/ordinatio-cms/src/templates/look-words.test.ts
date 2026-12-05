// ===========================================
// TESTS: Look-vs-Words split engine (Section Variations V2)
// ===========================================
// Proves the pure split/merge algebra and the render-seam resolver. The
// key-COMPLETENESS pin against real section props lives in apps/web's
// look-words-classification.test.ts (that is where SECTION_DEFAULTS — the
// authoritative per-section key set — lives); here we pin the classification
// to the registry (every registered section has an entry, halves disjoint) and
// prove the round-trip / null-safety properties that hold for ANY props.
// ===========================================

import { describe, it, expect } from 'vitest';

// Register every section so listSections() is the real, full set.
import './presets';

import { listSections } from './sections/types';
import {
  SECTION_LOOK_WORDS,
  splitLookWords,
  mergeLookWords,
  resolveSlotRenderProps,
} from './look-words';

describe('SECTION_LOOK_WORDS classification', () => {
  const registeredIds = listSections().map((s) => s.id);

  it('has an entry for every registered section (a new section without a classification fails here)', () => {
    // Catches: registering a section but forgetting to classify its keys —
    // which would make splitLookWords silently treat ALL its props as words.
    const missing = registeredIds.filter((id) => !(id in SECTION_LOOK_WORDS));
    expect(missing).toEqual([]);
  });

  it('has no classification entry for an unregistered section (no stale/orphan ids)', () => {
    // Catches: a classification key that no longer maps to a registered
    // section (a renamed/removed section leaving a dead entry behind).
    const orphans = Object.keys(SECTION_LOOK_WORDS).filter((id) => !registeredIds.includes(id));
    expect(orphans).toEqual([]);
  });

  it('classifies every key exactly once — look and words are disjoint per section', () => {
    // Catches: the same key listed in BOTH look and words, which would let
    // words shadow look on merge and quietly change the #38 contract.
    for (const [id, { look, words }] of Object.entries(SECTION_LOOK_WORDS)) {
      const overlap = look.filter((k) => words.includes(k));
      expect(overlap, `section '${id}' has keys in BOTH look and words`).toEqual([]);
    }
  });

  it('lists no duplicate keys within a section half', () => {
    for (const [id, { look, words }] of Object.entries(SECTION_LOOK_WORDS)) {
      expect(new Set(look).size, `section '${id}' look has duplicates`).toBe(look.length);
      expect(new Set(words).size, `section '${id}' words has duplicates`).toBe(words.length);
    }
  });
});

describe('splitLookWords', () => {
  it('routes each declared look key to look and everything else to words', () => {
    const { look, words } = splitLookWords('hero-feature', {
      heading: 'H', subheading: 'S', eyebrow: 'E', siteName: 'N',
      ctaText: 'C', ctaUrl: '/c', backgroundUrl: 'bg.jpg',
    });
    // backgroundUrl is the ONLY look key for hero-feature; the rest are words.
    expect(look).toEqual({ backgroundUrl: 'bg.jpg' });
    expect(words).toEqual({ heading: 'H', subheading: 'S', eyebrow: 'E', siteName: 'N', ctaText: 'C', ctaUrl: '/c' });
  });

  it('routes ALL of a multi-look-key section to look (not just one)', () => {
    // image-slide is a section with several look keys and zero words keys,
    // pinning a split that only routed the FIRST look key (or mis-routed the
    // rest to words) — the round-trip can't see that, it's partition-invariant.
    const { look, words } = splitLookWords('image-slide', {
      baseImageUrl: 'a', overImageUrl: 'b', direction: 'right',
    });
    expect(look).toEqual({ baseImageUrl: 'a', overImageUrl: 'b', direction: 'right' });
    expect(words).toEqual({});
  });

  it('hero-feature: routes its 2026-09-27 headingSize/subheadingPosition/contentTopOffset/styleOverrides look keys correctly, alongside its pre-existing look and words keys', () => {
    // Unlike the two tests above (which only exercise the look keys present
    // in their input), this pins hero-feature specifically — the section this
    // task's own diff modified — with ALL SIX of its current look keys
    // plus a representative words key present at once, so a regression that
    // mis-routes just headingSize/subheadingPosition/contentTopOffset/
    // styleOverrides (while leaving backgroundUrl/animation correctly
    // classified) is caught. A prior version of this file's hero-feature
    // split test only ever exercised `backgroundUrl` alone, which could not
    // have caught this class of bug.
    const { look, words } = splitLookWords('hero-feature', {
      backgroundUrl: 'bg.jpg', animation: 'fade-in', headingSize: '10vw', subheadingPosition: 'below', contentTopOffset: '20vh',
      styleOverrides: { 'cta-gap': '3vw' },
      heading: 'H',
    });
    expect(look).toEqual({
      backgroundUrl: 'bg.jpg', animation: 'fade-in', headingSize: '10vw', subheadingPosition: 'below', contentTopOffset: '20vh',
      styleOverrides: { 'cta-gap': '3vw' },
    });
    expect(words).toEqual({ heading: 'H' });
  });

  it('sends an UNCLASSIFIED key to words (safe per-page default, never dropped)', () => {
    // Catches: a split that drops unknown keys — which would lose data on a
    // section whose props gained a key before the classification did.
    const { look, words } = splitLookWords('hero-feature', { backgroundUrl: 'bg', brandNewKey: 'value' });
    expect(look).toEqual({ backgroundUrl: 'bg' });
    expect(words).toEqual({ brandNewKey: 'value' });
  });

  it('treats an unknown section as all-words (no look-set) rather than throwing', () => {
    const { look, words } = splitLookWords('not-a-real-section', { a: 1, b: 2 });
    expect(look).toEqual({});
    expect(words).toEqual({ a: 1, b: 2 });
  });

  it('returns two empty objects for null/undefined props', () => {
    expect(splitLookWords('hero-feature', null)).toEqual({ look: {}, words: {} });
    expect(splitLookWords('hero-feature', undefined)).toEqual({ look: {}, words: {} });
  });

  it('preserves array/object values by reference (no coercion of items/rows collections)', () => {
    const items = [{ title: 'A' }];
    const { words } = splitLookWords('product-grid', { eyebrow: 'x', items });
    expect(words.items).toBe(items); // same reference — collections are words, untouched
  });
});

describe('mergeLookWords', () => {
  it('unions look and words into one flat blob', () => {
    expect(mergeLookWords('hero-feature', { backgroundUrl: 'bg' }, { heading: 'H' }))
      .toEqual({ backgroundUrl: 'bg', heading: 'H' });
  });

  it('treats null/undefined halves as empty', () => {
    expect(mergeLookWords('hero-feature', null, { heading: 'H' })).toEqual({ heading: 'H' });
    expect(mergeLookWords('hero-feature', { backgroundUrl: 'bg' }, undefined)).toEqual({ backgroundUrl: 'bg' });
    expect(mergeLookWords('hero-feature', null, null)).toEqual({});
  });
});

describe('round-trip: mergeLookWords ∘ splitLookWords === identity', () => {
  // The load-bearing algebraic property — proven per registered section on
  // synthetic props built from that section's OWN classification, so every
  // section (and both its look and words keys) is exercised. The real-props
  // round-trip over SECTION_DEFAULTS is asserted in apps/web.
  for (const { id } of listSections()) {
    it(`${id}: split then merge reconstructs the original exactly`, () => {
      const cls = SECTION_LOOK_WORDS[id];
      const props: Record<string, unknown> = {};
      // Distinct sentinel per key so a merge that dropped/swapped a key is caught.
      [...cls.look, ...cls.words].forEach((k, i) => { props[k] = `v${i}:${k}`; });
      const { look, words } = splitLookWords(id, props);
      expect(mergeLookWords(id, look, words)).toEqual(props);
    });
  }

  it('round-trips even when props carry an unclassified key', () => {
    const props = { backgroundUrl: 'bg', heading: 'H', surpriseKey: 'z' };
    const { look, words } = splitLookWords('hero-feature', props);
    expect(mergeLookWords('hero-feature', look, words)).toEqual(props);
  });
});

describe('resolveSlotRenderProps', () => {
  it('renders from flat props when no look/words split is present (the pre-#38 path)', () => {
    // Catches: a resolver that composed look/words even when both are absent,
    // which would return {} and blank every existing (un-live-linked) slot.
    const props = { heading: 'H', backgroundUrl: 'bg' };
    expect(resolveSlotRenderProps({ component: 'hero-feature', props })).toEqual(props);
  });

  it('returns {} when a slot has neither split nor props', () => {
    expect(resolveSlotRenderProps({ component: 'hero-feature' })).toEqual({});
  });

  it('merges look ⊕ words when the slot is live-linked (look present)', () => {
    const resolved = resolveSlotRenderProps({
      component: 'hero-feature',
      props: { stale: 'ignored' }, // props is ignored once a variation supplies look
      look: { backgroundUrl: 'bg' },
      words: { heading: 'H' },
    });
    expect(resolved).toEqual({ backgroundUrl: 'bg', heading: 'H' });
  });

  it('merges with only a look half (a variation whose page has typed no words yet)', () => {
    expect(resolveSlotRenderProps({ component: 'hero-feature', look: { backgroundUrl: 'bg' } }))
      .toEqual({ backgroundUrl: 'bg' });
  });

  it('treats an EMPTY look ({}) as live-linked — merges with words (empty ≠ absent)', () => {
    // A variation with no design keys (e.g. hero-centered) snapshots look={};
    // the backfill really produces this. `{}` is present, so the slot IS
    // live-linked and renders words (not props). Pins the look={} branch that
    // the single non-empty "only a look half" test above does not exercise.
    expect(resolveSlotRenderProps({ component: 'hero-centered', props: { stale: 'x' }, look: {}, words: { heading: 'H' } }))
      .toEqual({ heading: 'H' });
  });

  it('SAFETY: words without look falls back to props — design is never dropped', () => {
    // Catches the F1 trap: after the #37 backfill every slot has words but no
    // look. A resolver gating on `words` would render words-only and drop the
    // design keys still in props. Gating on `look` keeps props authoritative
    // until a variation is actually linked.
    const props = { backgroundUrl: 'bg', heading: 'H' };
    expect(resolveSlotRenderProps({ component: 'hero-feature', props, words: { heading: 'edited' } }))
      .toEqual(props);
  });

  it('#53a: an assemble-born slot (no props, only words) renders its WORDS — a dangling live-link is NOT blank', () => {
    // #41 assemble-born slots carry props=null and hold content in `words`. When
    // the live-link dangles (deleted/cross-org/version-read miss) there is no
    // look; the OLD behavior returned {} → a BLANK live section that discarded the
    // words. Now the words render. Reverting the fallback turns this red.
    expect(resolveSlotRenderProps({ component: 'hero-feature', props: null, words: { heading: 'H' } })).toEqual({ heading: 'H' });
  });

  it('an empty-props ({}) slot with words renders the words too (empty props is not authoritative content)', () => {
    expect(resolveSlotRenderProps({ component: 'hero-feature', props: {}, words: { heading: 'H' } })).toEqual({ heading: 'H' });
  });

  it('a slot with neither props nor words nor look still yields {} (nothing to render)', () => {
    expect(resolveSlotRenderProps({ component: 'hero-feature' })).toEqual({});
  });
});

// The semantic look/words RULE (see look-words.ts header). A "design key" is
// background/hero imagery or a style/layout directive — the skin a variation
// shares across pages. This pins the classification's MEANING, not just its
// shape, where round-trip and render-parity — invariant to ANY partition of the
// keys — cannot.
//
// Honest scope of what each direction catches:
//  • "no words key is a DESIGN key" has teeth NOW: mis-filing `backgroundUrl`
//    (or any design key) as per-page words turns it RED immediately.
//  • "every look key is a DESIGN key" is a REGRESSION GUARD: DESIGN_KEYS today
//    equals the union of the table's look arrays, so this direction can't fail
//    on the current table — its job is to force a CONSCIOUS edit here whenever a
//    future look key is added (adding a per-page key like `heading` to a look
//    array without also declaring it design fails; that is the swap defense).
//    The "DESIGN_KEYS equals the union of look arrays" invariant that direction
//    relies on is itself pinned below (#58 deletion-teeth) — without that pin a
//    silent DESIGN_KEYS/look-array drift could make either direction vacuous.
// This is deliberately a GLOBAL top-level-name rule, which holds only because no
// top-level key name is design-in-one-section and per-page-content-in-another
// today (`imageUrl` is decorative in every section that has it; `photoUrl` is
// per-page everywhere). If a future section legitimately needs a top-level image
// as per-page content, split DESIGN_KEYS into a per-section rule then — the
// table already supports per-section divergence; only this test's rule is global.
const DESIGN_KEYS = new Set([
  // background / hero imagery
  'backgroundUrl', 'imageUrl', 'baseImageUrl', 'overlayImageUrl', 'overImageUrl', 'image1Url', 'image2Url',
  'leftImageUrl', 'rightImageUrl',
  // scatter-reveal's 5 photos — both the URL and asset-id variant are look
  // (images are design, per this file's own rule); see
  // SECTION_LOOK_WORDS['scatter-reveal']'s own comment for why the
  // asset-id variant is the one genuinely live on the real homepage today.
  'item1ImageUrl', 'item1ImageAssetId',
  'item2ImageUrl', 'item2ImageAssetId',
  'item3ImageUrl', 'item3ImageAssetId',
  'item4ImageUrl', 'item4ImageAssetId',
  'item5ImageUrl', 'item5ImageAssetId',
  // style / layout directives
  'layout', 'direction', 'animation',
  // DELIBERATELY NOT LISTED (found 2026-10-08, Task #123) — two different
  // reasons, not one:
  // 'dividers' (text-blocks' thin top-border divider) is genuinely DEAD —
  // confirmed via direct search, `ctx.props.dividers` is never read
  // anywhere in custom-sections.ts today. The whole feature it described
  // was removed outright per the spoke-page section-5 removal
  // (Max: "let's remove section 5 for now"); this is orphaned
  // documentation of a deleted feature, not a live phantom field.
  // 'stickyReveal' (next-steps-grid's sticky-pin reveal toggle) and 'flip'
  // (about-story's one-image mirror toggle) ARE both live — each a real
  // opt-in boolean read directly via `ctx.props.X === true`
  // (custom-sections.ts) — but never given a SECTION_DEFAULTS default, so
  // neither ever entered the look/words split system at all. Same
  // "phantom field" pattern as next-steps-grid's phantom `description`
  // and photo-split-reveal's phantom `left*` fields just above: discussed
  // in render code, genuinely unclassified anywhere in SECTION_LOOK_WORDS,
  // and safe to exclude from this pin list rather than invent a fake
  // default just to satisfy this invariant. If either of these two is
  // ever given a real SECTION_DEFAULTS default (making it a genuine
  // look-classified key), add it back here AND to its section's own
  // `look` array in the same commit. ('dividers' needs no such note — if
  // its feature is ever rebuilt, that's new code, not a revival.)
  // hero-feature's per-instance typography/order/position overrides
  // (2026-09-27, Max: 10vw heading + subtitle moved below it, then a
  // vertical-position override so a taller content stack still clears
  // the fold; each scoped to one page via a variation rather than the
  // shared master) — a font-size, an element-order choice, and a spacing
  // offset are all style directives, not per-page copy.
  'headingSize', 'subheadingPosition', 'contentTopOffset',
  // hero-feature's generic style-override escape hatch (2026-09-27, same
  // session as the three props directly above — Max: iterating via a
  // brand-new dedicated prop per tweak was too slow). Its VALUE is a map
  // of raw CSS custom-property overrides (a style directive by
  // construction, whatever keys it happens to hold at runtime), never
  // per-page copy — same "style directive" classification as layout/
  // direction/animation above, just object-shaped instead of scalar.
  'styleOverrides',
]);

describe('SECTION_LOOK_WORDS — semantic look/words rule (ships with the package)', () => {
  it('every look key is a DESIGN key (imagery or style directive) — no copy/content mis-shared', () => {
    for (const [id, { look }] of Object.entries(SECTION_LOOK_WORDS)) {
      const nonDesign = look.filter((k) => !DESIGN_KEYS.has(k));
      expect(nonDesign, `section '${id}' lists non-design key(s) as look`).toEqual([]);
    }
  });

  it('no words key is a DESIGN key (a design key mis-filed as per-page copy would fail here)', () => {
    for (const [id, { words }] of Object.entries(SECTION_LOOK_WORDS)) {
      const design = words.filter((k) => DESIGN_KEYS.has(k));
      expect(design, `section '${id}' lists design key(s) as words`).toEqual([]);
    }
  });

  // #58 deletion-teeth: the swap defense above is only as strong as the invariant
  // that DESIGN_KEYS IS exactly the set of keys the table treats as look. Pin it
  // directly — every drift now turns a test red, in BOTH directions:
  //   • drop a key from DESIGN_KEYS → the union still has it → RED (a real design
  //     key silently demoted, weakening the "no words key is design" guard);
  //   • move a per-page key (e.g. `heading`) into a look array without declaring
  //     it design → the union gains an extra key → RED (the swap that the prose
  //     above promised to catch, now with actual teeth);
  //   • a stale DESIGN_KEY matching no section's look → DESIGN_KEYS has an extra
  //     → RED (dead classification that would mask a future mis-file).
  it('DESIGN_KEYS is EXACTLY the union of every look array (the swap-defense invariant, with teeth) — #58', () => {
    const unionOfLookKeys = new Set<string>();
    for (const { look } of Object.values(SECTION_LOOK_WORDS)) {
      for (const k of look) unionOfLookKeys.add(k);
    }
    // Compare as sorted arrays for a legible diff on failure.
    expect([...unionOfLookKeys].sort()).toEqual([...DESIGN_KEYS].sort());
  });
});

describe('SECTION_LOOK_WORDS — key correctness vs the registry (ships with the package)', () => {
  it("classifies every registered section's required props (a section never needs an unclassified key)", () => {
    // Package-side key-correctness the extracted @ordinatio/cms carries itself
    // (F4): the full-coverage proof vs SECTION_DEFAULTS lives in apps/web, but
    // the registry's requiredProps live IN the package, so the package can
    // prove no required key is left unclassified without the app.
    for (const meta of listSections()) {
      const cls = SECTION_LOOK_WORDS[meta.id];
      if (!cls) continue; // presence is pinned by the earlier test
      const classified = new Set([...cls.look, ...cls.words]);
      const missing = meta.requiredProps.filter((k) => !classified.has(k));
      expect(missing, `section '${meta.id}' leaves required prop(s) unclassified`).toEqual([]);
    }
  });
});
