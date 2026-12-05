// ===========================================
// NAVIGATION — CTA emphasis regression tests
// ===========================================
// Pins the 2026-09-18 nav CTA emphasis change (Max: "make the CTA
// button in the nav white and increase font size for everything in
// the nav. we really need to emphasize our CTA button there"): the
// CTA link is now a solid white fill (was a transparent outline), and
// the logo/link/CTA font size moved from 11px to 13px.
//
// Also pins the real bug this same change shipped with, found by an
// independent WorldClass review (Architecture 34/100) and confirmed
// live: the first version used a bare `.ocms-nav__cta-link` selector,
// which LOSES a specificity fight against critical-css.ts's BASE_CSS
// rule `.ocms-nav .ocms-nav__link { color: #fff !important; }`
// (specificity (0,2,0) vs. the bare selector's (0,1,0)) — regardless of
// source order, since the CTA link renders with BOTH classes. Result:
// white text on the new white background, fully invisible. A test
// against this section's own CSS in isolation CANNOT see this — the
// colliding rule lives in a different file and only manifests once both
// are composed in real render order (BASE_CSS, then section CSS, see
// critical-css.ts's buildCriticalCSS). The cascade-aware test below is
// the mechanical proof this specific class of bug is closed.
// ===========================================

import { describe, it, expect } from 'vitest';
import { getSection, DEFAULT_THEME } from '../../index';
import { buildBaseCSS } from '../critical-css';
import { getActiveTheme } from '../../themes/active';

const BASE_CSS = buildBaseCSS(getActiveTheme().palette);
import type { SectionContext } from '../types';

function ctxFor(props: Record<string, unknown>): SectionContext {
  return {
    data: props,
    props,
    theme: DEFAULT_THEME,
    slotName: 'navigation',
    resolveAsset: (id: string) => `/api/cms/assets/${id}`,
  };
}

function render(props: Record<string, unknown>): string {
  const section = getSection('navigation');
  if (!section) throw new Error('navigation not registered');
  return section.render(ctxFor(props));
}

/**
 * CSS specificity of a single (non-comma-list) selector: (ids, classes
 * incl. attribute/pseudo-class selectors, elements). Combinators/
 * descendant whitespace are ignored — they don't affect specificity.
 * Sufficient for this file's flat, non-nested CSS; not a general CSS
 * parser.
 */
function specificity(selector: string): [number, number, number] {
  const ids = (selector.match(/#[\w-]+/g) ?? []).length;
  const classes = (selector.match(/\.[\w-]+|\[[^\]]+\]|:[\w-]+(?!\()/g) ?? []).length;
  const elements = (selector.match(/(^|[\s>+~])[a-zA-Z][\w-]*/g) ?? []).length;
  return [ids, classes, elements];
}

function compareSpecificity(a: [number, number, number], b: [number, number, number]): number {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

/**
 * Does a single (non-comma-list) selector match an element with the
 * given own classes, whose ancestor chain includes `ancestorClasses`?
 * Supports exactly the two shapes this file's real rules use: a bare
 * ".class" (matches via ownClasses), or "A B" — one ancestor class
 * selector, one descendant class selector (matches via ancestorClasses
 * + ownClasses). Not a general selector engine — this codebase's own
 * flat CSS never nests deeper than that for the rules under test here.
 */
function selectorMatchesElement(selector: string, ownClasses: string[], ancestorClasses: string[]): boolean {
  const parts = selector.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].startsWith('.') && ownClasses.includes(parts[0].slice(1));
  }
  if (parts.length === 2) {
    const [ancestorSel, ownSel] = parts;
    return (
      ancestorSel.startsWith('.') &&
      ownSel.startsWith('.') &&
      ancestorClasses.includes(ancestorSel.slice(1)) &&
      ownClasses.includes(ownSel.slice(1))
    );
  }
  return false;
}

/**
 * Resolves which declared value for `property` actually wins, in real
 * cascade order, for an element with `ownClasses` nested inside an
 * ancestor carrying `ancestorClasses` — by finding EVERY flat
 * (non-nested, non-@media) rule in `css` with ANY selector that matches
 * this element (via `selectorMatchesElement`, not exact-string
 * equality — the real 2026-09-18 bug was two DIFFERENT selectors,
 * ".ocms-nav .ocms-nav__link" and ".ocms-nav__cta-link", both
 * matching the same element through different classes; an exact-string
 * matcher would never see that collision at all, which is exactly the
 * bug in this test helper's own first draft, caught by the sanity-check
 * test below), then picking the highest-specificity match (ties broken
 * by later position in the concatenated source, matching real browser
 * cascade order).
 */
function resolveCascadeWinner(
  css: string,
  ownClasses: string[],
  ancestorClasses: string[],
  property: string,
): string | null {
  // Strip /* ... */ comments FIRST — this file's own doc comments quote
  // literal CSS rule text (including real `{`/`}` characters) as prose
  // examples, which desyncs a naive brace-matching rule extractor if
  // left in. Caught live while writing this exact test.
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  let winnerValue: string | null = null;
  let winnerSpecificity: [number, number, number] | null = null;
  let winnerIndex = -1;
  while ((match = ruleRe.exec(stripped)) !== null) {
    const selectorList = match[1].split(',').map((s) => s.trim());
    const matchingSelector = selectorList.find((s) => selectorMatchesElement(s, ownClasses, ancestorClasses));
    if (!matchingSelector) continue;
    const propRe = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;!]+?)\\s*(!important)?\\s*(?:;|$)`);
    const propMatch = match[2].match(propRe);
    if (!propMatch) continue;
    const value = propMatch[1].trim();
    const spec = specificity(matchingSelector);
    if (
      winnerSpecificity === null ||
      compareSpecificity(spec, winnerSpecificity) > 0 ||
      (compareSpecificity(spec, winnerSpecificity) === 0 && match.index > winnerIndex)
    ) {
      winnerValue = value;
      winnerSpecificity = spec;
      winnerIndex = match.index;
    }
  }
  return winnerValue;
}

describe('navigation — CTA cascade correctness against critical-css.ts BASE_CSS', () => {
  // The real rendered CTA <a> carries BOTH classes (ocms-nav__link,
  // ocms-nav__cta-link — see the "renders the CTA link with both
  // classes" test below) and is a descendant of the <nav
  // class="ocms-nav">. Both facts matter: the collision only exists
  // because ONE element is matched by TWO different selectors via TWO
  // different classes it happens to carry.
  const CTA_OWN_CLASSES = ['ocms-nav__link', 'ocms-nav__cta-link'];
  const CTA_ANCESTOR_CLASSES = ['ocms-nav'];

  it('the CTA link\'s color, in REAL render order (BASE_CSS then section CSS), resolves to var(--color-primary), not the colliding white-text rule', () => {
    const section = getSection('navigation');
    if (!section) throw new Error('navigation not registered');
    const realCSS = `${BASE_CSS}\n${section.css}`;
    const winner = resolveCascadeWinner(realCSS, CTA_OWN_CLASSES, CTA_ANCESTOR_CLASSES, 'color');
    expect(winner).toBe('var(--color-primary)');
  });

  it('sanity check: the resolver genuinely detects the ORIGINAL bug on the bare (pre-fix) selector shape', () => {
    // Proves resolveCascadeWinner isn't rigged to always return the
    // "right" answer — feed it the exact broken selector shape this
    // section shipped with initially (a bare .ocms-nav__cta-link, no
    // ancestor qualifier, specificity (0,1,0) — loses to BASE_CSS's
    // .ocms-nav .ocms-nav__link at (0,2,0)) and confirm the resolver
    // correctly reports the colliding rule's white text as the winner,
    // not var(--color-primary). This test's own first draft used an
    // exact-selector-string matcher instead of selectorMatchesElement
    // and returned null here (matching nothing) rather than the real
    // wrong answer — a genuinely different bug in the TEST, caught
    // before landing this fix, not the same one the code fix closes.
    const section = getSection('navigation');
    if (!section) throw new Error('navigation not registered');
    const brokenCSS = `${BASE_CSS}\n${section.css.replace(/\.ocms-nav \.ocms-nav__cta-link/g, '.ocms-nav__cta-link')}`;
    const winner = resolveCascadeWinner(brokenCSS, CTA_OWN_CLASSES, CTA_ANCESTOR_CLASSES, 'color');
    expect(winner).toBe('#fff');
  });
});

describe('navigation — CTA is a solid white fill, logo/link/CTA text is 13px', () => {
  it('the CTA link CSS is a solid white background, not a transparent outline', () => {
    const section = getSection('navigation');
    if (!section) throw new Error('navigation not registered');
    // Selector-shaped match (not a bare substring), same reasoning as
    // hero-variants.test.ts's CSS assertion — avoids colliding with this
    // rule's own prose comments mentioning "white"/background elsewhere.
    const ctaRuleMatch = section.css.match(/\.ocms-nav \.ocms-nav__cta-link\s*\{([^}]*)\}/);
    expect(ctaRuleMatch).not.toBeNull();
    const ctaRuleBody = ctaRuleMatch![1];
    expect(ctaRuleBody).toMatch(/background:\s*#fff/);
    expect(ctaRuleBody).toMatch(/color:\s*var\(--color-primary\)/);
  });

  it('the CTA link inverts to a white outline on hover (not staying solid)', () => {
    const section = getSection('navigation');
    if (!section) throw new Error('navigation not registered');
    const hoverRuleMatch = section.css.match(/\.ocms-nav \.ocms-nav__cta-link:hover\s*\{([^}]*)\}/);
    expect(hoverRuleMatch).not.toBeNull();
    expect(hoverRuleMatch![1]).toMatch(/background:\s*transparent/);
  });

  it('logo and link font sizes are 13px (not the old 11px)', () => {
    const section = getSection('navigation');
    if (!section) throw new Error('navigation not registered');
    const logoRule = section.css.match(/\.ocms-nav__logo\s*\{([^}]*)\}/)![1];
    const linkRule = section.css.match(/\.ocms-nav__link\s*\{([^}]*)\}/)![1];
    expect(logoRule).toMatch(/font-size:\s*13px/);
    expect(linkRule).toMatch(/font-size:\s*13px/);
  });

  it('the CTA link inherits font-size from the shared .ocms-nav__link rule, not its own declaration', () => {
    // The CTA link renders with BOTH classes (ocms-nav__link
    // ocms-nav__cta-link), so it inherits font-size from the shared
    // .ocms-nav__link rule rather than needing its own declaration —
    // assert that inheritance path is real, not just assumed.
    expect(render({ siteName: 'S', ctaText: 'Book', ctaUrl: '/book' })).toContain(
      'class="ocms-nav__link ocms-nav__cta-link"',
    );
    const section = getSection('navigation');
    if (!section) throw new Error('navigation not registered');
    const ctaRuleBody = section.css.match(/\.ocms-nav \.ocms-nav__cta-link\s*\{([^}]*)\}/)![1];
    expect(ctaRuleBody).not.toMatch(/font-size/);
  });

  it('renders the CTA link with both classes so both rules apply', () => {
    const html = render({ siteName: 'Example Studio', ctaText: 'Book Appointment', ctaUrl: '/book' });
    expect(html).toContain('class="ocms-nav__link ocms-nav__cta-link"');
    expect(html).toContain('Book Appointment');
  });

  it('the mobile slide-out panel link size is deliberately left at 0.9rem — not part of this change', () => {
    // Disclosed scope decision (Max's own ask was general — "everything
    // in the nav" — but the mobile panel's own link size was ALREADY
    // larger than the old desktop 11px, so it was left untouched rather
    // than bumped further). Pinned here so a future unrelated edit can't
    // silently drift this value without a test catching it.
    const section = getSection('navigation');
    if (!section) throw new Error('navigation not registered');
    const mobileLinkRule = section.css.match(/\.ocms-nav__panel \.ocms-nav__link\s*\{([^}]*)\}/)![1];
    expect(mobileLinkRule).toMatch(/font-size:\s*0\.9rem/);
  });
});

describe('navigation — logo image with optional wordmark', () => {
  it('logo image alone replaces the text when showWordmark is off (unchanged behavior)', () => {
    const html = render({ siteName: 'Example Studio', logoAssetId: 'logo1' });
    expect(html).toContain('<img src="/api/cms/assets/logo1" alt="Example Studio" />');
    expect(html).not.toContain('ocms-nav__wordmark');
  });

  it('showWordmark renders the image AND the site name as text', () => {
    const html = render({ siteName: 'Example Studio', logoAssetId: 'logo1', showWordmark: true });
    expect(html).toContain('<img src="/api/cms/assets/logo1"');
    expect(html).toContain('<span class="ocms-nav__wordmark">Example Studio</span>');
  });

  it('with the wordmark present the image is decorative, so the name is not announced twice', () => {
    const html = render({ siteName: 'Example Studio', logoAssetId: 'logo1', showWordmark: true });
    expect(html).toContain('alt=""');
    expect(html).not.toContain('alt="Example Studio"');
  });

  it('showWordmark without a logo image shows the plain text once', () => {
    const html = render({ siteName: 'Example Studio', showWordmark: true });
    expect(html.split('Example Studio').length - 1).toBe(1);
    expect(html).not.toContain('ocms-nav__wordmark');
  });

  it('escapes the site name inside the wordmark', () => {
    const html = render({ siteName: '<b>x</b>', logoAssetId: 'logo1', showWordmark: true });
    expect(html).toContain('<span class="ocms-nav__wordmark">&lt;b&gt;x&lt;/b&gt;</span>');
  });

  it('only a literal true enables it, not the string "false"', () => {
    const html = render({ siteName: 'Example Studio', logoAssetId: 'logo1', showWordmark: 'false' });
    expect(html).not.toContain('ocms-nav__wordmark');
  });

  it('showWordmark is a declared optional prop', () => {
    const section = getSection('navigation');
    expect(section?.meta.optionalProps).toContain('showWordmark');
  });

  it('an image that sits beside the wordmark is taller than a lone logo image', () => {
    const css = getSection('navigation')!.css;
    expect(css).toMatch(/\.ocms-nav__logo img:has\(\+ \.ocms-nav__wordmark\)\s*\{\s*height:\s*var\(--ocms-nav-logo-height,\s*40px\)/);
    expect(css).toMatch(/\.ocms-nav__logo img\s*\{\s*height:\s*var\(--ocms-nav-logo-height,\s*28px\)/);
  });
});

describe('navigation — logoHeight', () => {
  const withLogo = { siteName: 'Example Studio', logoAssetId: 'logo1' };

  it('sets the logo height as a CSS variable on the logo link', () => {
    const html = render({ ...withLogo, logoHeight: 64 });
    expect(html).toContain('<a href="/" class="ocms-nav__logo" style="--ocms-nav-logo-height:64px">');
  });

  it('emits no inline style when logoHeight is absent', () => {
    const html = render(withLogo);
    expect(html).toContain('<a href="/" class="ocms-nav__logo">');
    expect(html).not.toContain('--ocms-nav-logo-height');
  });

  it('clamps to the allowed range', () => {
    expect(render({ ...withLogo, logoHeight: 500 })).toContain('--ocms-nav-logo-height:120px');
    expect(render({ ...withLogo, logoHeight: 2 })).toContain('--ocms-nav-logo-height:16px');
  });

  it('rounds fractional values to whole pixels', () => {
    expect(render({ ...withLogo, logoHeight: 56.6 })).toContain('--ocms-nav-logo-height:57px');
  });

  it.each([['"64"'], ['"64px;color:red"'], [NaN], [Infinity], [null], [{}], [true]])(
    'ignores a non-number logoHeight (%s)',
    (bad) => {
      const html = render({ ...withLogo, logoHeight: typeof bad === 'string' ? JSON.parse(bad) : bad });
      expect(html).not.toContain('--ocms-nav-logo-height');
    },
  );

  it('is ignored without a logo image', () => {
    expect(render({ siteName: 'Example Studio', logoHeight: 64 })).not.toContain('--ocms-nav-logo-height');
  });

  it('the image height follows the variable, with a 28px default', () => {
    const css = getSection('navigation')!.css;
    expect(css).toMatch(/\.ocms-nav__logo img\s*\{\s*height:\s*var\(--ocms-nav-logo-height,\s*28px\)/);
  });

  it('the image beside a wordmark follows the variable too, with a 40px default', () => {
    const css = getSection('navigation')!.css;
    expect(css).toMatch(/img:has\(\+ \.ocms-nav__wordmark\)\s*\{\s*height:\s*var\(--ocms-nav-logo-height,\s*40px\)/);
  });

  it('the bar grows with a tall logo instead of clipping it', () => {
    const css = getSection('navigation')!.css;
    expect(css).toMatch(/\.ocms-nav__inner\s*\{[^}]*min-height:\s*40px/);
    expect(css).not.toMatch(/\.ocms-nav__inner\s*\{[^}]*[^-]height:\s*40px/);
  });

  it('is a declared optional prop', () => {
    expect(getSection('navigation')?.meta.optionalProps).toContain('logoHeight');
  });
});

