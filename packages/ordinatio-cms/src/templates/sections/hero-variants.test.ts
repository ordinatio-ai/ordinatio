// ===========================================
// HERO VARIANTS — render tests
// ===========================================
// Pins the hero-feature topbar CTA removal (2026-09-18, Max: "the CTA in
// the nav is doubled up") — every real page using hero-feature also
// carries a dedicated 'navigation' section, whose own persistent CTA
// sits in the exact same top-right corner as the topbar's own CTA did,
// since both are anchored near the very top of the page. The topbar's
// CTA link is now gone; the heading-wrap's own CTA-row (a distinct,
// non-redundant CTA further down the hero) must NOT have been affected
// — it shares the same ctaText/ctaUrl data as the removed topbar link.
// ===========================================

import { describe, it, expect } from 'vitest';
import { getSection, DEFAULT_THEME } from '../../index';
import type { SectionContext } from '../types';

function ctxFor(props: Record<string, unknown>): SectionContext {
  return {
    data: props,
    props,
    theme: DEFAULT_THEME,
    slotName: 'hero',
    resolveAsset: (id: string) => `/api/cms/assets/${id}`,
  };
}

function render(props: Record<string, unknown>): string {
  const section = getSection('hero-feature');
  if (!section) throw new Error('hero-feature not registered');
  return section.render(ctxFor(props));
}

// Distinct data/props objects — every other helper/test in this file uses
// the SAME object for both (matching how most existing sections are tested
// here), which can never expose a LOOK property silently reading from the
// wrong seam. This mirrors the real render pipeline (packages/ordinatio-cms/
// src/ssg/builder.ts): ctx.data always comes from resolveDataSource() when
// the slot carries a real dataSource, and ctx.props always comes from
// resolveSlotRenderProps()'s look/words merge — two independently-computed
// values that CAN diverge (a slot with its own dataSource overriding data
// while props still reflects the linked variation's look), not just a
// theoretical possibility. This test proves the seam holds unconditionally
// — regardless of whether a given slot's data/props happen to be identical
// objects (the common case today, since dataSource is comparatively rare)
// or genuinely different ones, headingSize/subheadingPosition must always
// come from props alone.
function renderWithSeparateDataAndProps(data: Record<string, unknown>, props: Record<string, unknown>): string {
  const section = getSection('hero-feature');
  if (!section) throw new Error('hero-feature not registered');
  return section.render({
    data,
    props,
    theme: DEFAULT_THEME,
    slotName: 'hero',
    resolveAsset: (id: string) => `/api/cms/assets/${id}`,
  });
}

describe('hero-feature — topbar CTA removed, content CTA untouched', () => {
  it('does not render a topbar CTA link even when ctaText/ctaUrl are set', () => {
    const html = render({ heading: 'H', ctaText: 'Book Your Fitting', ctaUrl: '/book' });
    expect(html).not.toContain('ocms-hero-feature__topbar-cta');
    // The arrow-prefixed topbar CTA's exact text must not appear anywhere
    // the topbar itself renders (guards against the link moving class but
    // keeping its markup) — the ONLY CTA text on the page is the one
    // legitimate occurrence inside the heading-wrap's own CTA-row below.
    const ctaOccurrences = [...html.matchAll(/Book Your Fitting/g)].length;
    expect(ctaOccurrences).toBe(1);
  });

  it('still renders the heading-wrap CTA-row — the topbar removal did not touch it', () => {
    const html = render({ heading: 'H', ctaText: 'Book Your Fitting', ctaUrl: '/book' });
    expect(html).toContain('ocms-hero-feature__cta-row');
    expect(html).toContain('class="ocms-hero-feature__cta"');
    expect(html).toContain('href="/book"');
    expect(html).toContain('Book Your Fitting');
  });

  it('topbar still renders the site name when set — only its CTA was removed', () => {
    const html = render({ heading: 'H', siteName: 'Example Studio' });
    expect(html).toContain('class="ocms-hero-feature__logo"');
    expect(html).toContain('Example Studio');
  });

  it('renders cleanly with neither ctaText nor siteName set', () => {
    const html = render({ heading: 'H' });
    expect(html).not.toContain('ocms-hero-feature__topbar-cta');
    expect(html).not.toContain('ocms-hero-feature__logo');
    expect(html).not.toContain('ocms-hero-feature__cta-row');
  });

  it('the shared CSS no longer defines a .topbar-cta rule anywhere (base, hover, or mobile)', () => {
    // The HTML-only assertions above prove the removed markup never renders,
    // but say nothing about the CSS itself — a future edit could silently
    // reintroduce a dead .ocms-hero-feature__topbar-cta{} rule (unused bytes
    // shipped to every page) or its mobile override without any HTML test
    // ever catching it, since no markup would reference the selector either
    // way. This asserts directly against the real registered section's own
    // exported CSS string.
    // Matches the real CSS selector shape only (".ocms-hero-feature__topbar-cta"
    // followed by a rule-opening or combinator character) — NOT a bare
    // substring match, since this file's own doc comments legitimately
    // mention the retired class name in prose (see the comment directly
    // above .ocms-hero-feature__topbar) and shouldn't fail this test.
    const section = getSection('hero-feature');
    if (!section) throw new Error('hero-feature not registered');
    expect(section.css).not.toMatch(/\.ocms-hero-feature__topbar-cta[\s{:,]/);
  });
});

describe('hero-feature — headingSize / subheadingPosition (per-instance LOOK props)', () => {
  it('defaults: no inline heading-size style, subtitle renders BEFORE the heading', () => {
    const html = render({ heading: 'Heading', subheading: 'Sub' });
    expect(html).not.toContain('--ocms-hero-feature-heading-size');
    expect(html).toContain('ocms-hero-feature__subtitle ocms-hero-feature__subtitle--above');
    const subIndex = html.indexOf('ocms-hero-feature__subtitle');
    const headingIndex = html.indexOf('ocms-hero-feature__heading"');
    expect(subIndex).toBeGreaterThan(-1);
    expect(headingIndex).toBeGreaterThan(-1);
    expect(subIndex).toBeLessThan(headingIndex);
  });

  it('a valid headingSize renders as an inline CSS custom property on the <h1>', () => {
    const html = render({ heading: 'Heading', headingSize: '10vw' });
    expect(html).toContain('<h1 class="ocms-hero-feature__heading" style="--ocms-hero-feature-heading-size: 10vw">');
  });

  it('an invalid/unsafe headingSize is dropped, not passed through', () => {
    const html = render({ heading: 'Heading', headingSize: '10vw"><script>alert(1)</script>' });
    expect(html).not.toContain('--ocms-hero-feature-heading-size');
    expect(html).not.toContain('<script>');
    expect(html).toContain('<h1 class="ocms-hero-feature__heading">Heading</h1>');
  });

  it('subheadingPosition: "below" renders the subtitle AFTER the heading, with the --below class', () => {
    const html = render({ heading: 'Heading', subheading: 'Sub', subheadingPosition: 'below' });
    expect(html).toContain('ocms-hero-feature__subtitle ocms-hero-feature__subtitle--below');
    // Not anchored on a trailing `"` (unlike the 'above' test above) — in
    // 'below' mode WITH a subheading the heading's own class attribute
    // gains the --tight-bottom modifier (see the dedicated tests below),
    // so `ocms-hero-feature__heading"` (immediate closing quote) would not
    // be found even though the heading element is genuinely present.
    const headingIndex = html.indexOf('ocms-hero-feature__heading');
    const subIndex = html.indexOf('ocms-hero-feature__subtitle');
    expect(headingIndex).toBeGreaterThan(-1);
    expect(subIndex).toBeGreaterThan(-1);
    expect(headingIndex).toBeLessThan(subIndex);
  });

  it('subheadingPosition: "below" WITH a subheading also puts --tight-bottom on the heading, so its own margin can\'t stack with the subtitle\'s top margin', () => {
    const html = render({ heading: 'Heading', subheading: 'Sub', subheadingPosition: 'below' });
    expect(html).toContain('<h1 class="ocms-hero-feature__heading ocms-hero-feature__heading--tight-bottom">Heading</h1>');
  });

  it('subheadingPosition: "below" with NO subheading text does NOT tighten the heading\'s margin — the heading\'s next sibling is still the CTA row in that case, same as "above"', () => {
    const html = render({ heading: 'Heading', ctaText: 'Book', ctaUrl: '/book', subheadingPosition: 'below' });
    expect(html).not.toContain('ocms-hero-feature__heading--tight-bottom');
    expect(html).toContain('<h1 class="ocms-hero-feature__heading">Heading</h1>');
  });

  it('an unrecognized subheadingPosition value falls back to "above" (fail-safe default)', () => {
    const html = render({ heading: 'Heading', subheading: 'Sub', subheadingPosition: 'sideways' });
    expect(html).toContain('ocms-hero-feature__subtitle--above');
    expect(html).not.toContain('ocms-hero-feature__subtitle--below');
  });

  it('"above" mode with no subheading text does not get --tight-bottom either — the untested 4th cell of the position×has-subheading matrix, byte-identical to this section\'s pre-diff behavior', () => {
    const html = render({ heading: 'Heading', ctaText: 'Book', ctaUrl: '/book' });
    expect(html).not.toContain('ocms-hero-feature__heading--tight-bottom');
    expect(html).toContain('<h1 class="ocms-hero-feature__heading">Heading</h1>');
  });

  it('the shared CSS genuinely defines the .heading--tight-bottom rule with margin-bottom: 0 — the class-attribute assertions above prove the HTML is right, but say nothing about whether the CSS rule they depend on actually exists (mirrors this file\'s own .topbar-cta-removal test precedent)', () => {
    const section = getSection('hero-feature');
    if (!section) throw new Error('hero-feature not registered');
    expect(section.css).toMatch(/\.ocms-hero-feature__heading\.ocms-hero-feature__heading--tight-bottom\s*\{[^}]*margin-bottom:\s*0/);
  });

  it.each(['vw', 'vh', 'px', 'rem', 'em', '%'])('accepts a valid in-range value for the %s unit', (unit) => {
    const html = render({ heading: 'Heading', headingSize: `10${unit}` });
    expect(html).toContain(`--ocms-hero-feature-heading-size: 10${unit}`);
  });

  it('is case-insensitive on the unit — "10VW" is standards-valid CSS and must not silently no-op', () => {
    const html = render({ heading: 'Heading', headingSize: '10VW' });
    expect(html).toContain('--ocms-hero-feature-heading-size: 10vw');
  });

  it('trims surrounding whitespace before validating, matching sanitizeCssUrl\'s own precedent', () => {
    const html = render({ heading: 'Heading', headingSize: '  10vw  ' });
    expect(html).toContain('--ocms-hero-feature-heading-size: 10vw');
  });

  it.each([42, null, undefined, {}, [], true])('a non-string headingSize (%p) is dropped, not coerced', (value) => {
    const html = render({ heading: 'Heading', headingSize: value });
    expect(html).not.toContain('--ocms-hero-feature-heading-size');
    expect(html).toContain('<h1 class="ocms-hero-feature__heading">Heading</h1>');
  });

  it.each([
    ['51vw', 'vw'], ['51vh', 'vh'], ['51%', '%'], ['31rem', 'rem'], ['31em', 'em'], ['501px', 'px'],
  ])('a value over its unit\'s sane bound (%s) is dropped, not passed through unbounded', (value) => {
    const html = render({ heading: 'Heading', headingSize: value });
    expect(html).not.toContain('--ocms-hero-feature-heading-size');
  });

  it.each([
    ['50vw', 'vw'], ['50vh', 'vh'], ['50%', '%'], ['30rem', 'rem'], ['30em', 'em'], ['500px', 'px'],
  ])('a value AT its unit\'s sane bound (%s) is still accepted (boundary is inclusive, not exclusive)', (value) => {
    const html = render({ heading: 'Heading', headingSize: value });
    expect(html).toContain(`--ocms-hero-feature-heading-size: ${value}`);
  });

  // Task #120 (2026-10-08): regression test for a real bug an independent
  // review caught before merge — a first draft raised CSS_LENGTH_MAX.vh
  // globally (to let the NEW `height` styleOverrides key reach 300vh),
  // which silently widened headingSize's/contentTopOffset's own cap too
  // (50vh -> 300vh), a real visitor-facing risk (an oversized heading can
  // stall/crash a low-end mobile browser). Fixed by scoping the wider cap
  // to ONLY the generic styleOverrides path (see STYLE_OVERRIDE_LENGTH_MAX's
  // own header comment) — this pins that headingSize genuinely did NOT
  // inherit it.
  it('headingSize does NOT inherit styleOverrides\' wider 300vh cap — 300vh is still rejected here, unlike the generic styleOverrides path below', () => {
    const html = render({ heading: 'Heading', headingSize: '300vh' });
    expect(html).not.toContain('--ocms-hero-feature-heading-size');
  });

  it('LOOK properties (headingSize, subheadingPosition) are read from ctx.props ONLY — a differing ctx.data value is ignored, proving a page\'s words can never override the variation\'s look', () => {
    const html = renderWithSeparateDataAndProps(
      { heading: 'Heading', subheading: 'Sub', headingSize: '999vw', subheadingPosition: 'below' }, // ctx.data — must be ignored for these 2 keys
      { headingSize: '10vw', subheadingPosition: 'above' }, // ctx.props — must win
    );
    // ctx.data's headingSize ('999vw') is both out-of-bounds AND simply the
    // wrong value — if this test only asserted absence of the ctx.data
    // value, a bug that read headingSize from ctx.data by accident could
    // still pass by coincidence (999vw is rejected by the bound either
    // way). Asserting the ctx.props value IS present is what actually
    // proves the read comes from the right seam.
    expect(html).toContain('--ocms-hero-feature-heading-size: 10vw');
    expect(html).not.toContain('999vw');
    expect(html).toContain('ocms-hero-feature__subtitle--above');
    expect(html).not.toContain('ocms-hero-feature__subtitle--below');
  });
});

describe('hero-feature — contentTopOffset (per-instance LOOK prop)', () => {
  it('defaults: no inline offset style on .heading-wrap', () => {
    const html = render({ heading: 'Heading' });
    expect(html).not.toContain('--ocms-hero-feature-content-top-offset');
    expect(html).toContain('<div class="ocms-hero-feature__heading-wrap">');
  });

  it('a valid contentTopOffset renders as an inline CSS custom property on .heading-wrap', () => {
    const html = render({ heading: 'Heading', contentTopOffset: '20vh' });
    expect(html).toContain('<div class="ocms-hero-feature__heading-wrap" style="--ocms-hero-feature-content-top-offset: 20vh">');
  });

  it.each(['vw', 'vh', 'px', 'rem', 'em', '%'])('accepts a valid in-range value for the %s unit, same 6-unit coverage as headingSize', (unit) => {
    const html = render({ heading: 'Heading', contentTopOffset: `10${unit}` });
    expect(html).toContain(`--ocms-hero-feature-content-top-offset: 10${unit}`);
  });

  it('shares sanitizeCssLength with headingSize — an invalid/unsafe value is dropped the same way', () => {
    const html = render({ heading: 'Heading', contentTopOffset: '20vh"><script>alert(1)</script>' });
    expect(html).not.toContain('--ocms-hero-feature-content-top-offset');
    expect(html).not.toContain('<script>');
    // Matching the analogous headingSize XSS test's thoroughness: not just
    // "the bad value is gone," but that .heading-wrap renders with its
    // exact clean fallback markup — no stray/partial style attribute left
    // behind by a sanitizer that rejected the value only partway through.
    expect(html).toContain('<div class="ocms-hero-feature__heading-wrap">');
  });

  it.each([
    ['51vw', 'vw'], ['51vh', 'vh'], ['51%', '%'], ['31rem', 'rem'], ['31em', 'em'], ['501px', 'px'],
  ])('a value over its unit\'s sane bound (%s) is dropped, not passed through unbounded — same 6-unit coverage as headingSize', (value) => {
    const html = render({ heading: 'Heading', contentTopOffset: value });
    expect(html).not.toContain('--ocms-hero-feature-content-top-offset');
  });

  it.each([
    ['50vw', 'vw'], ['50vh', 'vh'], ['50%', '%'], ['30rem', 'rem'], ['30em', 'em'], ['500px', 'px'],
  ])('a value AT its unit\'s sane bound (%s) is still accepted (boundary is inclusive, not exclusive) — same 6-unit coverage as headingSize', (value) => {
    const html = render({ heading: 'Heading', contentTopOffset: value });
    expect(html).toContain(`--ocms-hero-feature-content-top-offset: ${value}`);
  });

  // Task #120 (2026-10-08): same regression pin as headingSize's own —
  // contentTopOffset must NOT inherit styleOverrides' wider 300vh cap either.
  it('contentTopOffset does NOT inherit styleOverrides\' wider 300vh cap — 300vh is still rejected here', () => {
    const html = render({ heading: 'Heading', contentTopOffset: '300vh' });
    expect(html).not.toContain('--ocms-hero-feature-content-top-offset');
  });

  it('is case-insensitive on the unit, same as headingSize — "20VH" is standards-valid CSS', () => {
    const html = render({ heading: 'Heading', contentTopOffset: '20VH' });
    expect(html).toContain('--ocms-hero-feature-content-top-offset: 20vh');
  });

  it('trims surrounding whitespace before validating, same as headingSize', () => {
    const html = render({ heading: 'Heading', contentTopOffset: '  20vh  ' });
    expect(html).toContain('--ocms-hero-feature-content-top-offset: 20vh');
  });

  it.each([42, null, undefined, {}, [], true])('a non-string contentTopOffset (%p) is dropped, not coerced', (value) => {
    const html = render({ heading: 'Heading', contentTopOffset: value });
    expect(html).not.toContain('--ocms-hero-feature-content-top-offset');
  });

  it('headingSize and contentTopOffset are independent — setting one does not affect whether the other renders', () => {
    const html = render({ heading: 'Heading', headingSize: '10vw', contentTopOffset: '20vh' });
    expect(html).toContain('--ocms-hero-feature-heading-size: 10vw');
    expect(html).toContain('--ocms-hero-feature-content-top-offset: 20vh');
  });

  it('LOOK properties read from ctx.props ONLY — a differing ctx.data.contentTopOffset is ignored, matching the headingSize/subheadingPosition isolation proof above', () => {
    const html = renderWithSeparateDataAndProps(
      { heading: 'Heading', contentTopOffset: '99vh' }, // ctx.data — must be ignored (also out of bounds, so absence alone wouldn't prove the seam; see the analogous headingSize test above)
      { contentTopOffset: '20vh' }, // ctx.props — must win
    );
    expect(html).toContain('--ocms-hero-feature-content-top-offset: 20vh');
    expect(html).not.toContain('99vh');
  });

  it('the shared CSS genuinely reads the custom property with the documented 40.768vh fallback, not a hardcoded value only', () => {
    const section = getSection('hero-feature');
    if (!section) throw new Error('hero-feature not registered');
    expect(section.css).toMatch(/\.ocms-hero-feature__heading-wrap\s*\{[^}]*padding-top:\s*var\(--ocms-hero-feature-content-top-offset,\s*40\.768vh\)/);
  });
});

describe('hero-feature — styleOverrides (generic per-instance LOOK escape hatch)', () => {
  it('defaults: no inline style on the outer <section>', () => {
    const html = render({ heading: 'Heading' });
    expect(html).toMatch(/^<section class="ocms-hero-feature">/);
  });

  it('a valid entry renders as an inline CSS custom property on the outer <section>, prefixed ocms-hero-feature-', () => {
    const html = render({ heading: 'Heading', styleOverrides: { 'cta-gap': '3vw' } });
    expect(html).toMatch(/^<section class="ocms-hero-feature" style="--ocms-hero-feature-cta-gap: 3vw">/);
  });

  it('multiple valid entries render as separate declarations, in insertion order, in one style attribute', () => {
    const html = render({ heading: 'Heading', styleOverrides: { 'cta-gap': '3vw', 'contact-size': '1vw' } });
    expect(html).toMatch(/^<section class="ocms-hero-feature" style="--ocms-hero-feature-cta-gap: 3vw; --ocms-hero-feature-contact-size: 1vw">/);
  });

  it.each(['vw', 'vh', 'px', 'rem', 'em', '%'])('accepts a valid in-range value for the %s unit, same 6-unit coverage as headingSize/contentTopOffset', (unit) => {
    const html = render({ heading: 'Heading', styleOverrides: { 'x': `10${unit}` } });
    expect(html).toContain(`--ocms-hero-feature-x: 10${unit}`);
  });

  it.each([
    ['51vw', 'vw'], ['301vh', 'vh'], ['51%', '%'], ['31rem', 'rem'], ['31em', 'em'], ['501px', 'px'],
  ])('a value over its unit\'s sane bound (%s) is dropped, not passed through unbounded — same 6-unit coverage as headingSize/contentTopOffset', (value) => {
    const html = render({ heading: 'Heading', styleOverrides: { x: value } });
    expect(html).not.toContain('--ocms-hero-feature-x');
  });

  it.each([
    ['50vw', 'vw'], ['300vh', 'vh'], ['50%', '%'], ['30rem', 'rem'], ['30em', 'em'], ['500px', 'px'],
  ])('a value AT its unit\'s sane bound (%s) is still accepted (boundary is inclusive, not exclusive)', (value) => {
    const html = render({ heading: 'Heading', styleOverrides: { x: value } });
    expect(html).toContain(`--ocms-hero-feature-x: ${value}`);
  });

  it('a value is case-insensitive on the unit and trims surrounding whitespace, same as headingSize/contentTopOffset — shares sanitizeCssLength verbatim', () => {
    const html = render({ heading: 'Heading', styleOverrides: { x: '20VH', y: '  20vh  ' } });
    expect(html).toContain('--ocms-hero-feature-x: 20vh');
    expect(html).toContain('--ocms-hero-feature-y: 20vh');
  });

  it('an entry with an invalid/unsafe VALUE is dropped, others in the same map still render — per-entry, not all-or-nothing', () => {
    const html = render({ heading: 'Heading', styleOverrides: { 'cta-gap': '3vw"><script>alert(1)</script>', 'contact-size': '1vw' } });
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('--ocms-hero-feature-cta-gap');
    expect(html).toContain('--ocms-hero-feature-contact-size: 1vw');
  });

  it.each([
    'Cta-Gap', // uppercase — keys are lowercase-only by design (values are case-insensitive, keys are not)
    '-leading-dash',
    '1starts-with-digit',
    'has space',
    'has;semicolon',
    'has:colon',
    'has"quote',
    '',
  ])('an entry with an invalid KEY shape (%p) is dropped entirely — the key becomes literal CSS text too', (badKey) => {
    const html = render({ heading: 'Heading', styleOverrides: { [badKey]: '3vw', 'contact-size': '1vw' } });
    expect(html).not.toContain('3vw');
    expect(html).toContain('--ocms-hero-feature-contact-size: 1vw');
  });

  it.each(['a string', 42, null, ['x', 'y'], true])('a non-plain-object styleOverrides (%p) is treated as absent, not coerced or thrown', (value) => {
    const html = render({ heading: 'Heading', styleOverrides: value as unknown as Record<string, unknown> });
    expect(html).toMatch(/^<section class="ocms-hero-feature">/);
  });

  it('caps at 20 entries — a 21st entry is silently dropped rather than growing the style attribute unbounded', () => {
    const many: Record<string, string> = {};
    for (let i = 0; i < 25; i++) many[`k${i}`] = '1vw';
    const html = render({ heading: 'Heading', styleOverrides: many });
    const count = [...html.matchAll(/--ocms-hero-feature-k\d+:/g)].length;
    expect(count).toBe(20);
  });

  it('the cap counts only ACCEPTED (valid) entries — invalid entries ahead of a valid one never crowd it out', () => {
    // Deliberately proves the OPPOSITE of a stricter "examine at most 20
    // entries total, valid or not" design: a real earlier draft of this cap
    // counted every entry regardless of validity, which meant a handful of
    // typos ahead of real overrides could silently swallow later valid ones
    // past position 20 — a real usability regression for the one path (raw
    // JSON PATCH, no dedicated UI) this field is actually edited through.
    // Rejected in favor of the simpler, more forgiving design this pins:
    // many invalid entries cost a cheap regex test each but never consume
    // any of the 20-entry budget, so a genuinely valid entry anywhere in
    // the map — even the 26th key overall — still renders.
    const many: Record<string, string> = {};
    for (let i = 0; i < 25; i++) many[`BAD KEY ${i}`] = '1vw'; // invalid key shape (spaces, uppercase)
    many['valid-one'] = '2vw'; // a real, valid 26th entry
    const html = render({ heading: 'Heading', styleOverrides: many });
    expect(html).toContain('--ocms-hero-feature-valid-one: 2vw');
  });

  it('STYLE_OVERRIDE_MAX_SCAN (500) is a separate, far larger hard ceiling — a valid entry well within it is found regardless of how many invalid ones precede it, but one past it is not', () => {
    // Proves the two caps are genuinely independent: 300 typo'd keys is far
    // more than any realistic admin mistake, but still well under the 500-
    // entry scan ceiling, so a valid entry among them is found exactly like
    // the smaller 25-typo case above — the ceiling doesn't engage for
    // anything resembling normal (if messy) real-world use.
    const withinCeiling: Record<string, string> = {};
    for (let i = 0; i < 300; i++) withinCeiling[`BAD KEY ${i}`] = '1vw';
    withinCeiling['valid-within'] = '3vw';
    expect(render({ heading: 'Heading', styleOverrides: withinCeiling })).toContain('--ocms-hero-feature-valid-within: 3vw');

    // A genuinely pathological payload — 600 keys, valid entry placed past
    // position 500 — DOES hit the hard ceiling and is correctly dropped,
    // proving the ceiling is real and not just documented.
    const pastCeiling: Record<string, string> = {};
    for (let i = 0; i < 600; i++) pastCeiling[`BAD KEY ${i}`] = '1vw';
    pastCeiling['valid-past-ceiling'] = '4vw';
    const html = render({ heading: 'Heading', styleOverrides: pastCeiling });
    expect(html).not.toContain('valid-past-ceiling');
  });

  it('a dedicated named prop (headingSize) takes precedence over a colliding styleOverrides entry for the SAME underlying custom property — CSS inheritance, not special-cased', () => {
    // headingSize sets --ocms-hero-feature-heading-size directly on the <h1>;
    // styleOverrides sets whatever key it's given on the outer <section>. To
    // actually collide, styleOverrides must be handed the same suffix
    // ('heading-size') headingSize itself uses.
    const html = render({ heading: 'Heading', headingSize: '10vw', styleOverrides: { 'heading-size': '40vw' } });
    expect(html).toContain('<section class="ocms-hero-feature" style="--ocms-hero-feature-heading-size: 40vw">');
    expect(html).toContain('style="--ocms-hero-feature-heading-size: 10vw"');
    // The <h1>'s own inline declaration is a DESCENDANT redeclaration of the
    // same custom property inherited from the <section> — real browsers
    // resolve that to the descendant's value (10vw) for anything reading
    // var(--ocms-hero-feature-heading-size) inside the <h1>'s own subtree.
    // This test pins that BOTH declarations are genuinely present in the
    // markup (not that one suppressed the other at render time) — the
    // actual precedence is a CSS engine behavior, not something this
    // renderer's own output can prove by itself.
  });

  it('contentTopOffset (a different target element, .heading-wrap) has the identical collision-precedence behavior as headingSize above', () => {
    // Symmetric to the headingSize collision test — contentTopOffset targets a
    // DIFFERENT descendant (.heading-wrap, not <h1>), so this proves the same
    // CSS-inheritance precedence holds regardless of which dedicated prop /
    // target element is involved, not just the one already tested above.
    const html = render({ heading: 'Heading', contentTopOffset: '20vh', styleOverrides: { 'content-top-offset': '40vh' } });
    expect(html).toContain('<section class="ocms-hero-feature" style="--ocms-hero-feature-content-top-offset: 40vh">');
    expect(html).toContain('style="--ocms-hero-feature-content-top-offset: 20vh"');
  });

  it('a key AT the 61-char length bound (1 + 60) is accepted; one char OVER it is dropped', () => {
    const atBound = 'a' + 'b'.repeat(60); // 61 chars total — matches /^[a-z][a-z0-9-]{0,60}$/
    const overBound = 'a' + 'b'.repeat(61); // 62 chars — one over
    expect(render({ heading: 'Heading', styleOverrides: { [atBound]: '3vw' } })).toContain(`--ocms-hero-feature-${atBound}: 3vw`);
    const html = render({ heading: 'Heading', styleOverrides: { [overBound]: '3vw' } });
    expect(html).not.toContain('3vw');
    expect(html).toMatch(/^<section class="ocms-hero-feature">/);
  });

  it('LOOK properties read from ctx.props ONLY — a differing ctx.data.styleOverrides is ignored, matching the isolation proof above', () => {
    const html = renderWithSeparateDataAndProps(
      { heading: 'Heading', styleOverrides: { x: '99vw' } }, // ctx.data — must be ignored
      { styleOverrides: { x: '20vw' } }, // ctx.props — must win
    );
    expect(html).toContain('--ocms-hero-feature-x: 20vw');
    expect(html).not.toContain('99vw');
  });

  // Task #120 (2026-10-08): height override, now the mechanism supports a
  // value well above the original 50vh cap (vh raised to 300 specifically
  // for this), and the real shared CSS has a var() hook reading it.
  it('a height override value well above the pre-Task-#120 50vh cap is accepted (vh cap raised to 300)', () => {
    const html = render({ heading: 'Heading', styleOverrides: { height: '130vh' } });
    expect(html).toContain('--ocms-hero-feature-height: 130vh');
  });

  it('the shared CSS genuinely reads --ocms-hero-feature-height with the documented 240vh/240dvh fallback pair, not a hardcoded value only', () => {
    const section = getSection('hero-feature');
    if (!section) throw new Error('hero-feature not registered');
    expect(section.css).toContain('height: var(--ocms-hero-feature-height, 240vh); height: var(--ocms-hero-feature-height, 240dvh);');
  });

  // Task #120 (2026-10-08): sanitizeCssColor, reached only through
  // styleOverrides (no dedicated color-named LOOK prop was added).
  it.each([
    ['#fff', '#fff'], ['#FFF', '#FFF'], ['#ffffff', '#ffffff'], ['#ffffffff', '#ffffffff'], ['#f0a', '#f0a'],
    ['rgb(255, 0, 0)', 'rgb(255, 0, 0)'], ['rgba(0, 0, 0, 0.5)', 'rgba(0, 0, 0, 0.5)'],
    ['hsl(200, 50%, 50%)', 'hsl(200, 50%, 50%)'], ['hsla(200, 50%, 50%, 0.3)', 'hsla(200, 50%, 50%, 0.3)'],
    ['transparent', 'transparent'], ['CurrentColor', 'currentcolor'],
  ])('a valid color value (%s) is accepted and passed through via styleOverrides', (input, expected) => {
    const html = render({ heading: 'Heading', styleOverrides: { 'cta-color': input } });
    expect(html).toContain(`--ocms-hero-feature-cta-color: ${expected}`);
  });

  it.each([
    'url(javascript:alert(1))',
    'expression(alert(1))',
    'rgb(256, 0, 0)', // channel out of range
    'hsl(361, 0%, 0%)', // hue out of range
    'rgb(1, 2)', // too few args
    '#ff', // invalid hex length
    '#fffff', // invalid hex length (5)
    'red"; } .evil { color: red',
    '',
  ])('an unsafe or malformed color value (%p) is rejected — falls through to sanitizeCssLength, also rejects, so the entry is dropped entirely', (value) => {
    const html = render({ heading: 'Heading', styleOverrides: { 'cta-color': value, 'contact-size': '1vw' } });
    expect(html).not.toContain('cta-color');
    expect(html).toContain('--ocms-hero-feature-contact-size: 1vw');
  });

  // 6 independent keys (3 resting + 3 hover), not fewer coupled ones — see
  // the shared CSS's own comment for why: both real live pages' own
  // pre-migration customCss (read directly from production before this
  // was built) needed all 6 to hold 6 genuinely different values.
  it('the shared CSS genuinely reads all 3 resting keys (cta-bg/cta-color/cta-border-color) independently, each with its own distinct unset-fallback matching the pre-Task-#120 look', () => {
    const section = getSection('hero-feature');
    if (!section) throw new Error('hero-feature not registered');
    expect(section.css).toContain('background: var(--ocms-hero-feature-cta-bg, transparent);');
    expect(section.css).toContain('color: var(--ocms-hero-feature-cta-color, #fff);');
    expect(section.css).toContain('border-color: var(--ocms-hero-feature-cta-border-color, rgba(255,255,255,0.45));');
  });

  it('the shared CSS genuinely reads all 3 hover keys (cta-hover-bg/cta-hover-color/cta-hover-border-color) independently — hover TEXT is now genuinely overridable too, not hardcoded', () => {
    const section = getSection('hero-feature');
    if (!section) throw new Error('hero-feature not registered');
    expect(section.css).toContain('background: var(--ocms-hero-feature-cta-hover-bg, #fff);');
    expect(section.css).toContain('color: var(--ocms-hero-feature-cta-hover-color, var(--feature-grey, rgb(33,35,37)));');
    expect(section.css).toContain('border-color: var(--ocms-hero-feature-cta-hover-border-color, #fff);');
  });

  it('setting all 6 CTA color keys at once (reproducing the real production customCss this migration replaces) renders every custom property correctly', () => {
    const html = render({
      heading: 'Heading',
      styleOverrides: {
        'cta-bg': '#fff', 'cta-color': 'rgb(33,35,37)', 'cta-border-color': '#fff',
        'cta-hover-bg': 'transparent', 'cta-hover-color': '#fff', 'cta-hover-border-color': 'rgba(255,255,255,0.45)',
      },
    });
    expect(html).toContain('--ocms-hero-feature-cta-bg: #fff');
    expect(html).toContain('--ocms-hero-feature-cta-color: rgb(33,35,37)');
    expect(html).toContain('--ocms-hero-feature-cta-border-color: #fff');
    expect(html).toContain('--ocms-hero-feature-cta-hover-bg: transparent');
    expect(html).toContain('--ocms-hero-feature-cta-hover-color: #fff');
    expect(html).toContain('--ocms-hero-feature-cta-hover-border-color: rgba(255,255,255,0.45)');
  });
});

describe('hero-diagonal — optional call-to-action button', () => {
  function renderDiagonal(props: Record<string, unknown>): string {
    const section = getSection('hero-diagonal');
    if (!section) throw new Error('hero-diagonal not registered');
    return section.render(ctxFor(props));
  }
  const base = { heading: 'Custom Chairs in Springfield', subheading: 'Custom orders and true custom.' };

  it('renders the button under the subheading when ctaText is set', () => {
    const html = renderDiagonal({ ...base, ctaText: 'Book Appointment', ctaUrl: 'https://example.com/book' });
    expect(html).toContain('<a href="https://example.com/book" class="ocms-hero-diagonal__cta">Book Appointment</a>');
    const sub = html.indexOf('ocms-hero-diagonal__sub-heading');
    const cta = html.indexOf('ocms-hero-diagonal__cta"');
    const subEnd = html.indexOf('</div>', sub);
    expect(cta).toBeGreaterThan(sub);
    expect(cta).toBeLessThan(subEnd);
  });

  it('renders no button at all when ctaText is absent, so existing pages are unchanged', () => {
    const html = renderDiagonal(base);
    expect(html).not.toContain('ocms-hero-diagonal__cta');
    expect(html).not.toContain('<a ');
  });

  it('renders no button for a blank ctaText', () => {
    expect(renderDiagonal({ ...base, ctaText: '', ctaUrl: '/book' })).not.toContain('ocms-hero-diagonal__cta"');
  });

  it('escapes the button text', () => {
    const html = renderDiagonal({ ...base, ctaText: '<script>alert(1)</script>', ctaUrl: '/book' });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('turns an unsafe link into # instead of writing it into the page', () => {
    const html = renderDiagonal({ ...base, ctaText: 'Go', ctaUrl: 'javascript:alert(1)' });
    expect(html).toContain('<a href="#" class="ocms-hero-diagonal__cta">Go</a>');
    expect(html).not.toContain('javascript:');
  });

  it('keeps a relative link as written', () => {
    expect(renderDiagonal({ ...base, ctaText: 'Contact', ctaUrl: '/contact' })).toContain('href="/contact" class="ocms-hero-diagonal__cta"');
  });

  it('falls back to # when ctaText is set without a ctaUrl', () => {
    expect(renderDiagonal({ ...base, ctaText: 'Go' })).toContain('<a href="#" class="ocms-hero-diagonal__cta">Go</a>');
  });

  it('ships a default style for the button in the section CSS', () => {
    const section = getSection('hero-diagonal');
    expect(section?.css ?? '').toContain('.ocms-hero-diagonal__cta');
  });
});
