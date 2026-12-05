// ===========================================
// NEXT STEPS GRID — render tests
// ===========================================
// A plain 4-card CTA grid, no choreography module (no scroll-driven
// geometry to prove correct — see this section's own header comment
// in custom-sections.ts for why). This file proves the REAL
// registered renderer: card content, the highlighted-card modifier
// class, link hrefs, and that an empty/missing `items` array renders
// an empty grid rather than throwing.
// ===========================================

import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { activateTheme } from '../../themes/activate';
import { exampleBrandTheme } from '../../themes/example-brand-theme';
import { neutralTheme } from '../../themes/neutral';
import { getSection, DEFAULT_THEME } from '../../index';
import type { SectionContext } from '../types';

function ctxFor(props: Record<string, unknown>): SectionContext {
  return {
    data: props,
    props,
    theme: DEFAULT_THEME,
    slotName: 'next-steps-grid',
    resolveAsset: (id: string) => `/api/cms/assets/${id}`,
  };
}

function render(props: Record<string, unknown>): string {
  const section = getSection('next-steps-grid');
  if (!section) throw new Error('next-steps-grid not registered');
  return section.render(ctxFor(props));
}

const FOUR_ITEMS = [
  { eyebrow: 'MOST POPULAR', title: 'Book a First Fitting', description: 'Meet with us in person or online.', ctaText: 'Book Now', ctaUrl: '/book', highlighted: true },
  { eyebrow: 'EXPLORE', title: 'Learn About Our Fabrics', description: 'The finest mills in Italy and England.', ctaText: 'See the Fabrics', ctaUrl: '/fabrics' },
  { eyebrow: 'OUR STORY', title: 'Learn About Example Studio', description: 'Our philosophy and craft.', ctaText: 'About Us', ctaUrl: '/about' },
  { eyebrow: 'QUESTIONS?', title: 'Speak with Someone', description: 'We are here to help.', ctaText: 'Contact Us', ctaUrl: '/contact' },
];

describe('next-steps-grid — rendering', () => {
  it('renders all 4 cards with their own title, description, and CTA link', () => {
    const html = render({ items: FOUR_ITEMS });
    for (const item of FOUR_ITEMS) {
      expect(html).toContain(item.title);
      expect(html).toContain(item.description);
      expect(html).toContain(`href="${item.ctaUrl}"`);
      expect(html).toContain(item.ctaText);
    }
  });

  it('exactly ONE card gets the --highlighted modifier class — the one item marked highlighted:true', () => {
    const html = render({ items: FOUR_ITEMS });
    const highlightedCount = (html.match(/ocms-next-steps__card--highlighted/g) ?? []).length;
    expect(highlightedCount).toBe(1);
    // Confirm it's specifically the "Book a First Fitting" card, not an arbitrary one.
    const cardStart = html.indexOf('Book a First Fitting');
    const precedingChunk = html.slice(Math.max(0, cardStart - 400), cardStart);
    expect(precedingChunk).toContain('ocms-next-steps__card--highlighted');
  });

  it('no card is highlighted when no item sets highlighted:true', () => {
    const items = FOUR_ITEMS.map((item) => ({ ...item, highlighted: false }));
    const html = render({ items });
    expect(html).not.toContain('ocms-next-steps__card--highlighted');
  });

  it('renders the intro eyebrow/heading/description when provided', () => {
    const html = render({ eyebrow: 'HOW CAN WE HELP', heading: 'Where would you like to start?', description: 'Pick what you need.', items: FOUR_ITEMS });
    expect(html).toContain('HOW CAN WE HELP');
    expect(html).toContain('Where would you like to start?');
    expect(html).toContain('Pick what you need.');
  });

  it('renders an empty grid without throwing when items is missing entirely', () => {
    expect(() => render({})).not.toThrow();
    const html = render({});
    expect(html).toContain('ocms-next-steps__grid');
    expect(html).not.toContain('ocms-next-steps__card"');
  });

  it('escapes HTML in card content (title/description/CTA text) — no unescaped markup injection', () => {
    const html = render({
      items: [{ title: '<script>alert(1)</script>', description: 'desc', ctaText: 'Go', ctaUrl: '/x' }],
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });
});

// Task: "we need a background image for section 6 ... currently it's just a
// white background" — this section had NO background-image rendering at all
// before this; `backgroundAssetId` was already present in both /custom's
// and /custom-orders's real live content (set during the Hub Template
// Unification) but silently dropped on the floor. These tests prove the
// fix end to end, mirroring hero.ts/hero-variants.ts's own established
// backgroundUrl/backgroundAssetId dual-field convention.
describe('next-steps-grid — background image (real feature, previously missing entirely)', () => {
  it('renders no background style and no overlay div when neither backgroundUrl nor backgroundAssetId is set — unchanged from before this feature existed', () => {
    const html = render({ items: FOUR_ITEMS });
    expect(html).not.toContain('--ocms-next-steps-bg');
    expect(html).not.toContain('ocms-next-steps__bg-overlay');
  });

  it('backgroundUrl renders as the --ocms-next-steps-bg CSS var and a visible overlay div', () => {
    const html = render({ items: FOUR_ITEMS, backgroundUrl: 'https://images.unsplash.com/photo-123?w=1200' });
    expect(html).toContain("--ocms-next-steps-bg: url('https://images.unsplash.com/photo-123?w=1200')");
    expect(html).toContain('<div class="ocms-next-steps__bg-overlay"></div>');
  });

  it('an unsafe backgroundUrl does NOT fall back to a valid backgroundAssetId — the fallback order resolves bgUrl-vs-bgAssetId BEFORE sanitization, so a truthy-but-unsafe URL wins outright and the result is no background at all, matching hero.ts/hero-variants.ts\'s own identical fallback order', () => {
    const html = render({ items: FOUR_ITEMS, backgroundUrl: 'javascript:alert(1)', backgroundAssetId: 'asset-42' });
    expect(html).not.toContain('--ocms-next-steps-bg');
    expect(html).not.toContain('ocms-next-steps__bg-overlay');
    expect(html).not.toContain('/api/cms/assets/asset-42');
  });

  it('backgroundAssetId resolves through ctx.resolveAsset when no backgroundUrl is set', () => {
    const html = render({ items: FOUR_ITEMS, backgroundAssetId: 'asset-42' });
    expect(html).toContain("--ocms-next-steps-bg: url('/api/cms/assets/asset-42')");
  });

  it('backgroundUrl wins over backgroundAssetId when both are set — matches hero\'s own precedent exactly', () => {
    const html = render({ items: FOUR_ITEMS, backgroundUrl: 'https://real.example.com/a.jpg', backgroundAssetId: 'should-be-ignored' });
    expect(html).toContain('https://real.example.com/a.jpg');
    expect(html).not.toContain('should-be-ignored');
  });

  it('sanitizes an unsafe backgroundUrl (javascript: scheme) down to empty — no style attribute or overlay rendered, matching sanitizeCssUrl\'s own documented contract', () => {
    const html = render({ items: FOUR_ITEMS, backgroundUrl: 'javascript:alert(1)' });
    expect(html).not.toContain('--ocms-next-steps-bg');
    expect(html).not.toContain('ocms-next-steps__bg-overlay');
    expect(html).not.toContain('javascript:');
  });

  it('escapes CSS-breaking characters in a backgroundUrl so it cannot break out of the url(\'...\') context — verifies the actual percent-encoded replacement, not just the absence of the raw payload (an absence-only check would also pass if the whole value were silently dropped, which is a different and weaker guarantee)', () => {
    const html = render({ items: FOUR_ITEMS, backgroundUrl: "https://example.com/x.jpg');}</style><script>alert(1)</script>" });
    expect(html).not.toContain("');}</style>");
    expect(html).not.toContain('<script>alert(1)</script>');
    // sanitizeCssUrl's real contract (packages/ordinatio-cms/src/templates/
    // image-utils.ts:191) percent-encodes each breakout character individually
    // rather than stripping the value — confirm the encoded form is actually
    // present, proving the URL was sanitized in place and still rendered
    // (not silently discarded, which would also make the two checks above
    // pass for the wrong reason).
    // sanitizeCssUrl only encodes the quote/paren/semicolon/backslash/
    // whitespace set (the chars that can break out of a CSS url('...')
    // literal) — not `<`/`>`/`/`/`}`, which are harmless inside that
    // context and stay literal. Encoded form below reflects that real,
    // narrower contract exactly, not a broader HTML-escaping one.
    // REAL CONTAINING CONTEXT, stated explicitly: the value renders inside
    // an HTML style="..." ATTRIBUTE (`style="--ocms-next-steps-bg:
    // url('${safeBg}')"` below), never inside a literal <style> block —
    // this payload's `</style>` fragment is a kitchen-sink probe for
    // several unrelated breakout shapes at once (quote-then-semicolon,
    // then stray markup-looking text), not a claim that a real <style>
    // tag exists anywhere on this attribute-value render path.
    expect(html).toContain("https://example.com/x.jpg%27%29%3B}</style><script>alert%281%29</script>");
    expect(html).toContain("--ocms-next-steps-bg: url('https://example.com/x.jpg%27%29%3B}</style><script>alert%281%29</script>')");
  });

  it('the generated CSS gives .ocms-next-steps a real background-image rule driven by the same CSS var the inline style sets', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    expect(section.css).toContain('background-image: var(--ocms-next-steps-bg, none)');
  });

  it('the generated CSS makes the background overlay sit BEHIND the intro text and card grid via explicit stacking context, not DOM order alone — regression guard for the documented stacking-order mechanism in nextStepsGridCSS\'s own header comment', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const overlayRule = css.match(/\.ocms-next-steps__bg-overlay\s*\{([^}]*)\}/)![1];
    expect(overlayRule).toContain('position: absolute');
    expect(overlayRule).not.toMatch(/z-index/);
    const introRule = css.match(/\.ocms-next-steps__intro\s*\{([^}]*)\}/)![1];
    expect(introRule).toContain('position: relative');
    expect(introRule).toMatch(/z-index:\s*1/);
    const gridRule = css.match(/\.ocms-next-steps__grid\s*\{([^}]*)\}/)![1];
    expect(gridRule).toContain('position: relative');
    expect(gridRule).toMatch(/z-index:\s*1/);
  });

  it('the overlay rule declares pointer-events: none — regression guard for the other load-bearing property in nextStepsGridCSS\'s own header comment: a position:absolute;inset:0 overlay covering the whole section would otherwise block every CTA card link underneath it', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const overlayRule = css.match(/\.ocms-next-steps__bg-overlay\s*\{([^}]*)\}/)![1];
    expect(overlayRule).toContain('pointer-events: none');
  });
});

// Dark-overlay restoration — this design was previously live on /custom and
// /custom-orders as page-level customCss (never committed to git), was lost
// when an unrelated reseed overwrote those pages' customCss, and collided
// with this package's own light-overlay default when the background-image
// feature above first shipped (the page looked "washed out" because the
// highlighted card's own light background rendered nearly solid over the
// photo). These tests cover the REBUILT design — dark overlay, cream text,
// transparent cards — now a genuine component default rather than a
// page-level hack, gated behind the `ocms-next-steps--has-bg` modifier
// class so every non-photo usage of this section (the common case site-wide)
// is provably unaffected.
describe('next-steps-grid — dark-overlay-on-photo design (--has-bg)', () => {
  it('the overlay rule is dark and configurable via --ocms-next-steps-overlay, matching the exact CSS custom property already live in production page customCss — not the light cream value this design replaces', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const overlayRule = css.match(/\.ocms-next-steps__bg-overlay\s*\{([^}]*)\}/)![1];
    expect(overlayRule).toContain('rgba(0,0,0,var(--ocms-next-steps-overlay, 0.55))');
    expect(overlayRule).not.toContain('243,240,236');
  });

  it('the <section> gets the ocms-next-steps--has-bg modifier class when a background image is set', () => {
    const html = render({ items: FOUR_ITEMS, backgroundUrl: 'https://real.example.com/photo.jpg' });
    const sectionTag = html.slice(0, html.indexOf('>') + 1);
    expect(sectionTag).toContain('ocms-next-steps--has-bg');
  });

  it('the <section> does NOT get the --has-bg modifier class when no background image is set — every ordinary (non-photo) usage of this section site-wide is unaffected', () => {
    const html = render({ items: FOUR_ITEMS });
    const sectionTag = html.slice(0, html.indexOf('>') + 1);
    expect(sectionTag).not.toContain('ocms-next-steps--has-bg');
  });

  it('the --has-bg modifier class is also absent when the backgroundUrl is unsafe and falls through to no background at all', () => {
    const html = render({ items: FOUR_ITEMS, backgroundUrl: 'javascript:alert(1)' });
    const sectionTag = html.slice(0, html.indexOf('>') + 1);
    expect(sectionTag).not.toContain('ocms-next-steps--has-bg');
  });

  it('--has-bg declares a dark fallback background-color (plus cream text) via a COMPOUND selector, not a bare class, with BOTH properties reading real theme tokens (var(--feature-grey/--feature-cream, ...)) rather than a bare rgb() literal — matching this file\'s own established theming convention', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/(?<!\.ocms-next-steps)\.ocms-next-steps--has-bg\s*\{[^}]*background-color/);
    const fallbackRule = css.match(/\.ocms-next-steps\.ocms-next-steps--has-bg\s*\{([^}]*)\}/)![1];
    expect(fallbackRule).toContain('background-color: var(--feature-grey, rgb(33,35,37))');
    expect(fallbackRule).toContain('color: var(--feature-cream, rgb(243,240,236))');
  });

  it('the --has-bg fallback rule has strictly higher CSS specificity than the base .ocms-next-steps rule it overrides — a necessary (not sufficient) condition for it to win regardless of source order. NOTE on what this test does NOT prove: this package\'s test environment is Node, not jsdom/a browser (vitest.config.ts: environment: \'node\', no CSSOM available) — this is a selector-component count, not a real browser cascade resolution via getComputedStyle. The combined-layers browser harness used during this fix\'s own manual verification (component CSS + the real production customCss, screenshotted in a live Chromium tab) is what actually proved the rendered result; this test only guards the STRUCTURAL property (2 class selectors vs 1) that verification depended on, so a future accidental selector change is caught here mechanically rather than only by a repeat of that one-off manual check', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const baseRule = css.match(/\.ocms-next-steps\s*\{([^}]*)\}/)![0];
    const hasBgRule = css.match(/\.ocms-next-steps\.ocms-next-steps--has-bg\s*\{([^}]*)\}/)![0];
    const hasBgSpecificityClasses = (hasBgRule.match(/\.ocms-next-steps[\w-]*/g) ?? []).length;
    const baseSpecificityClasses = (baseRule.match(/\.ocms-next-steps[\w-]*/g) ?? []).length;
    expect(hasBgSpecificityClasses).toBe(2);
    expect(baseSpecificityClasses).toBe(1);
    expect(hasBgSpecificityClasses).toBeGreaterThan(baseSpecificityClasses);
  });

  it('--has-bg scopes cream text colors onto the heading/eyebrow/description — restoring the exact previously-live design, not a newly invented one', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toMatch(/\.ocms-next-steps\.ocms-next-steps--has-bg\s*\{[^}]*color:\s*var\(--feature-cream,\s*rgb\(243,\s*240,\s*236\)\)/);
    const eyebrowRule = css.match(/\.ocms-next-steps--has-bg \.ocms-next-steps__eyebrow\s*\{([^}]*)\}/)![1];
    expect(eyebrowRule).toContain('rgba(243,240,236,0.7)');
    const descriptionRule = css.match(/\.ocms-next-steps--has-bg \.ocms-next-steps__description\s*\{([^}]*)\}/)![1];
    expect(descriptionRule).toContain('rgba(243,240,236,0.8)');
  });

  it('--has-bg makes every card (including the highlighted one) transparent with a cream border — so the photo shows through, instead of a solid card blocking most of the image', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const cardBlock = css.match(/\.ocms-next-steps--has-bg \.ocms-next-steps__card,\s*\.ocms-next-steps--has-bg \.ocms-next-steps__card--highlighted\s*\{([^}]*)\}/)![1];
    expect(cardBlock).toContain('background: transparent');
    expect(cardBlock).toContain('rgba(243,240,236,0.4)');
  });

  it('--has-bg flips a hovered card to a cream fill with dark text — the inverse of the default blue-on-white hover', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const hoverRule = css.match(/\.ocms-next-steps--has-bg \.ocms-next-steps__card:hover\s*\{([^}]*)\}/)![1];
    expect(hoverRule).toContain('background: var(--feature-cream, rgb(243,240,236))');
    expect(hoverRule).toContain('color: var(--feature-grey, rgb(33,35,37))');
  });

  it('--has-bg flips the card-link divider to dark on hover too — otherwise it stays a near-invisible cream-on-cream hairline right as the card is being actively interacted with', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const hoverLinkRule = css.match(/\.ocms-next-steps--has-bg \.ocms-next-steps__card:hover \.ocms-next-steps__card-link\s*\{([^}]*)\}/)![1];
    expect(hoverLinkRule).toContain('rgba(33,35,37,0.3)');
  });

  it('--has-bg scopes its own mutual-exclusivity override — a highlighted card losing its glow to a hovered sibling returns to the transparent/cream-border state, not the default navy/white one', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const mutexRule = css.match(/\.ocms-next-steps--has-bg \.ocms-next-steps__grid:has\(\.ocms-next-steps__card:hover\) \.ocms-next-steps__card--highlighted:not\(:hover\)\s*\{([^}]*)\}/)![1];
    expect(mutexRule).toContain('background: transparent');
    expect(mutexRule).toContain('rgba(243,240,236,0.4)');
  });

  it('--has-bg gives the card-link divider a cream border so it stays visible against the dark overlay', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const linkRule = css.match(/\.ocms-next-steps--has-bg \.ocms-next-steps__card-link\s*\{([^}]*)\}/)![1];
    expect(linkRule).toContain('rgba(243,240,236,0.3)');
  });

  it('none of the --has-bg scoped rules leak onto a plain (no-photo) render — every selector requires the modifier class, so the default light styling is untouched', () => {
    const html = render({ items: FOUR_ITEMS });
    expect(html).not.toContain('ocms-next-steps--has-bg');
  });
});

describe('next-steps-grid — highlight color follows the active theme brand colour', () => {
  beforeEach(() => activateTheme(exampleBrandTheme));
  afterEach(() => activateTheme(neutralTheme));

  function stripComments(css: string): string {
    return css.replace(/\/\*[\s\S]*?\*\//g, '');
  }

  it('the --highlighted card uses var(--feature-blue, <brand>) — not the old charcoal (--feature-grey) or a plain primary (--color-primary/#1a1a2e)', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = stripComments(section.css);
    const rule = css.match(/\.ocms-next-steps__card--highlighted\s*\{([^}]*)\}/)![1];
    expect(rule).toContain('var(--feature-blue, #2a4d8f)');
    expect(rule).not.toContain('--feature-grey');
    expect(rule).not.toContain('--color-primary');
    expect(rule).not.toContain('#1a1a2e');
  });

  it('hovering ANY card previews the same brand treatment', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = stripComments(section.css);
    const hoverRule = css.match(/\.ocms-next-steps__card:hover\s*\{([^}]*)\}/)![1];
    expect(hoverRule).toContain('background: var(--feature-blue, #2a4d8f)');
    expect(hoverRule).toContain('color: var(--feature-cream, rgb(243,240,236))');
    expect(hoverRule).toContain('border-color: var(--feature-blue, #2a4d8f)');
    expect(hoverRule).not.toContain('#1a1a2e');
  });

  it('the highlighted card and the generic hover state use the IDENTICAL color, not two different blues that could drift apart', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = stripComments(section.css);
    const highlightedRule = css.match(/\.ocms-next-steps__card--highlighted\s*\{([^}]*)\}/)![1];
    const hoverRule = css.match(/\.ocms-next-steps__card:hover\s*\{([^}]*)\}/)![1];
    const highlightedBg = highlightedRule.match(/background:\s*([^;]+);/)![1];
    const hoverBg = hoverRule.match(/background:\s*([^;]+);/)![1];
    expect(hoverBg).toBe(highlightedBg);
  });
});

describe('next-steps-grid — mutual exclusivity (2026-09-23: Max, live feedback: "Even if i\'m mousover #4, #1 is always lit up... It shoudl be lit up by default but reverts to behavior of all the other boxes")', () => {
  function stripComments(css: string): string {
    return css.replace(/\/\*[\s\S]*?\*\//g, '');
  }

  it('a :has()-based rule un-lights the highlighted card whenever a DIFFERENT card in the same grid is hovered', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = stripComments(section.css);
    // Exact selector match — proves the rule is scoped to THIS grid
    // (via :has()) and excludes the highlighted card's own :hover
    // state (:not(:hover)), not just any :has() rule that happens to
    // exist somewhere in the CSS.
    expect(css).toContain(
      '.ocms-next-steps__grid:has(.ocms-next-steps__card:hover) .ocms-next-steps__card--highlighted:not(:hover) {',
    );
  });

  it('the un-lit override resets background/color/border to the EXACT same values as an ordinary, non-highlighted card at rest', () => {
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = stripComments(section.css);
    const baseCardRule = css.match(/\.ocms-next-steps__card\s*\{([^}]*)\}/)![1];
    const overrideRule = css.match(
      /\.ocms-next-steps__grid:has\(\.ocms-next-steps__card:hover\) \.ocms-next-steps__card--highlighted:not\(:hover\)\s*\{([^}]*)\}/,
    )![1];
    const baseBackground = baseCardRule.match(/background:\s*([^;]+);/)![1];
    const overrideBackground = overrideRule.match(/background:\s*([^;]+);/)![1];
    expect(overrideBackground).toBe(baseBackground);
    // The base card rule itself only declares `color: inherit;` (relying
    // on the section's own ambient charcoal color) — the override can't
    // rely on inheritance the same way once --highlighted's OWN color
    // declaration has already applied at a point in the cascade, so it
    // must restate the real resolved charcoal value explicitly. Checked
    // directly against the section root's own ambient color rather than
    // assumed.
    // Line-start anchored (NOT a bare /color:/ substring match) — `.ocms-
    // next-steps` itself declares `background-color:` (added 2026-10-05,
    // the real background-image LOOK feature) ABOVE its own standalone
    // `color:` property, and `background-color:` contains the literal
    // substring "color:" — an unanchored regex here would silently grab
    // THAT value instead of the real text color, which is exactly the
    // false-failure this anchor exists to prevent (caught live: this
    // test failed with ambientColor resolving to the background-color's
    // cream value until this fix).
    const sectionRootRule = css.match(/\.ocms-next-steps\s*\{([^}]*)\}/)![1];
    const ambientColor = sectionRootRule.match(/^\s*color:\s*([^;]+);/m)![1];
    const overrideColor = overrideRule.match(/^\s*color:\s*([^;]+);/m)![1];
    expect(overrideColor).toBe(ambientColor);
    const baseBorder = baseCardRule.match(/border:\s*1px solid\s*([^;]+);/)![1];
    const overrideBorderColor = overrideRule.match(/border-color:\s*([^;]+);/)![1];
    expect(overrideBorderColor).toBe(baseBorder);
  });

  it('the override is scoped with :not(:hover) — hovering the highlighted card itself must NOT trigger the un-light reset', () => {
    // A regression here would mean the override rule accidentally
    // matches the highlighted card while IT is the one being hovered,
    // which (given equal-or-higher specificity and later source order)
    // would fight its own :hover blue state and could flicker.
    const section = getSection('next-steps-grid');
    if (!section) throw new Error('next-steps-grid not registered');
    const css = stripComments(section.css);
    const overrideSelectorMatch = css.match(/\.ocms-next-steps__grid:has\([^)]*\) \.ocms-next-steps__card--highlighted[^{]*\{/);
    expect(overrideSelectorMatch).not.toBeNull();
    expect(overrideSelectorMatch![0]).toContain(':not(:hover)');
  });
});

describe('next-steps-grid — stickyReveal (2026-10-01, Max: "transition like the third section on the home page [text-cta] but instead of two panels, it\'s one panel")', () => {
  it('omitted or false renders the exact plain markup, byte-identical to today — every existing caller is unaffected', () => {
    const withoutProp = render({ items: FOUR_ITEMS });
    const explicitFalse = render({ items: FOUR_ITEMS, stickyReveal: false });
    expect(withoutProp).toBe(explicitFalse);
    expect(withoutProp).toContain('<section class="ocms-next-steps">');
    expect(withoutProp).not.toContain('ocms-next-steps--sticky-reveal');
    expect(withoutProp).not.toContain('ocms-next-steps__sticky');
    expect(withoutProp).not.toContain('ocms-next-steps__panel');
  });

  it('true wraps the existing content in a single sticky/panel shell — no second panel, unlike text-cta\'s two-panel version', () => {
    const html = render({ items: FOUR_ITEMS, stickyReveal: true });
    expect(html).toContain('ocms-next-steps--sticky-reveal');
    expect(html).toContain('ocms-next-steps__sticky');
    // Exactly one panel DOM element — the whole point of "instead of
    // two panels, it's one panel." (the class name also appears twice
    // more inside the per-instance <style> block's own CSS selectors,
    // which is expected and not what this assertion is checking.)
    const panelElementCount = (html.match(/<div class="ocms-next-steps__panel">/g) ?? []).length;
    expect(panelElementCount).toBe(1);
    expect(html).not.toContain('ocms-next-steps__panel--2');
    // The real content (cards, intro) still renders inside it.
    expect(html).toContain('Book a First Fitting');
    expect(html).toContain('ocms-next-steps__card--highlighted');
  });

  it('sets a real per-instance named view-timeline on the section root, matching text-cta\'s own mechanism', () => {
    const html = render({ items: FOUR_ITEMS, stickyReveal: true });
    expect(html).toMatch(/style="view-timeline: --ns-tl-[a-z0-9]+ block/);
  });

  it('REVISED 2026-10-01, Max: "I\'d like the animation to start as soon as the section appears" — the panel\'s reveal now runs across the section\'s own entry phase (entry 0% -> entry 100%), not a short window starting at the sticky lock point', () => {
    const html = render({ items: FOUR_ITEMS, stickyReveal: true });
    expect(html).toMatch(/\.ocms-next-steps__panel \{ animation: ocms-ns-panel-in linear both; animation-timeline: --ns-tl-[a-z0-9]+; animation-range: entry 0% entry 100%; \}/);
    const section = getSection('next-steps-grid')!;
    const unlockMatch = section.css.match(/height:\s*170vh/);
    expect(unlockMatch).not.toBeNull();
  });

  it('a shorter overall scroll height than the homepage\'s own 200vh text-cta section — Max\'s explicit answer: a shorter, snappier section', () => {
    const section = getSection('next-steps-grid')!;
    const rule = section.css.match(/\.ocms-next-steps--sticky-reveal\s*\{([^}]*)\}/)![1];
    expect(rule).toMatch(/height:\s*170vh/);
    expect(rule).toMatch(/height:\s*170svh/);
  });

  it('falls back to a fully visible, static panel when animation-timeline is unsupported', () => {
    const html = render({ items: FOUR_ITEMS, stickyReveal: true });
    expect(html).toMatch(/@supports not \(animation-timeline: view\(\)\) \{ \.ocms-ns-[a-z0-9]+ \.ocms-next-steps__panel \{ opacity: 1; transform: none; \} \}/);
  });

  it('disables the sticky-pin on mobile (max-width:700px) — a 4-card stack risks hiding cards below the fold in a fixed 100dvh box, unlike text-cta\'s always-short content', () => {
    const section = getSection('next-steps-grid')!;
    const mobileIdx = section.css.lastIndexOf('@media (max-width: 700px)');
    expect(mobileIdx).toBeGreaterThan(-1);
    const mobileBlock = section.css.slice(mobileIdx);
    expect(mobileBlock).toContain('.ocms-next-steps--sticky-reveal {');
    expect(mobileBlock).toMatch(/\.ocms-next-steps--sticky-reveal \{[^}]*position:\s*static;/);
    expect(mobileBlock).toContain('.ocms-next-steps__sticky {');
    expect(mobileBlock).toMatch(/\.ocms-next-steps__sticky \{[^}]*position:\s*static;/);
    expect(mobileBlock).toMatch(/\.ocms-next-steps__panel \{\s*opacity:\s*1;\s*transform:\s*none;\s*\}/);
  });

  it('the reveal animation itself only attaches at min-width:701px — the mobile reset above has nothing fighting it for specificity', () => {
    const html = render({ items: FOUR_ITEMS, stickyReveal: true });
    expect(html).toMatch(/@media \(min-width: 701px\) \{ \.ocms-ns-[a-z0-9]+ \.ocms-next-steps__panel \{ animation: ocms-ns-panel-in linear both;/);
  });

  it('a backgroundUrl still resolves onto the section root (inherited down to .sticky) even in stickyReveal mode', () => {
    const html = render({ items: FOUR_ITEMS, stickyReveal: true, backgroundUrl: 'https://example.com/bg.jpg' });
    expect(html).toContain("--ocms-next-steps-bg: url('https://example.com/bg.jpg')");
  });

  it('REAL ADDITION 2026-10-01, Max: "I don\'t want them to just appear... should be scrolling up" — the panel travels a real, visible 150px (not the original 22px fade-nudge), both in its default rule and its keyframe', () => {
    const section = getSection('next-steps-grid')!;
    const panelRule = section.css.match(/\.ocms-next-steps__panel\s*\{([^}]*)\}/)![1];
    expect(panelRule).toMatch(/transform:\s*translateY\(150px\)/);
    const keyframeBlock = section.css.match(/@keyframes ocms-ns-panel-in\s*\{([\s\S]*?)\n\}/)![1];
    expect(keyframeBlock).toMatch(/from \{ opacity: 0; transform: translateY\(150px\); \}/);
    expect(keyframeBlock).toMatch(/to\s+\{ opacity: 1; transform: translateY\(0\); \}/);
  });

  it('REAL ADDITION 2026-10-01, Max: "I wanted that background image to have the corners grow like... the two cards on the home page" (photo-split-reveal) — the background photo is now a real, separate .__bg element (not .sticky\'s own CSS background-image) that scales DOWN from zoomed-in (1.3) to its normal full-framed size (1), its true corners growing into view as the crop pulls back', () => {
    const html = render({ items: FOUR_ITEMS, stickyReveal: true, backgroundUrl: 'https://example.com/bg.jpg' });
    expect(html).toContain('<div class="ocms-next-steps__bg"></div>');
    const section = getSection('next-steps-grid')!;
    const bgRule = section.css.match(/\.ocms-next-steps__bg\s*\{([^}]*)\}/)![1];
    expect(bgRule).toMatch(/transform:\s*scale\(1\.3\)/);
    expect(bgRule).toMatch(/z-index:\s*0/);
    const keyframeBlock = section.css.match(/@keyframes ocms-ns-bg-grow\s*\{([\s\S]*?)\n\}/)![1];
    expect(keyframeBlock).toMatch(/from \{ transform: scale\(1\.3\); \}/);
    expect(keyframeBlock).toMatch(/to\s+\{ transform: scale\(1\); *\}/);
    expect(html).toMatch(/\.ocms-ns-[a-z0-9]+ \.ocms-next-steps__bg \{ animation: ocms-ns-bg-grow linear both; animation-timeline: --ns-tl-[a-z0-9]+; animation-range: entry 0% entry 100%; \}/);
  });

  it('REAL CORRECTION 2026-10-01 (two rounds), Max: "the background I see is gray, I don\'t want to see that. I want just the image, not the background" — round 1 (scale DOWN from 0.75) exposed the section\'s cream background in the shrunk margin; round 2 (clip-path masking a full-size image) was ALSO wrong, since a clip-path\'s masked-out region renders nothing and still falls through to the same background. The only one of the three techniques that is correct BY CONSTRUCTION: scale never goes below 1, so the photo is always at least full-size (overflowing, trimmed by .sticky\'s own overflow:clip) at every frame — there is no value in this animation\'s own range where the image could be smaller than its box.', () => {
    const section = getSection('next-steps-grid')!;
    const bgRule = section.css.match(/\.ocms-next-steps__bg\s*\{([^}]*)\}/)![1];
    expect(bgRule).toMatch(/background-size:\s*cover/);
    expect(bgRule).not.toMatch(/clip-path/);
    const keyframeBlock = section.css.match(/@keyframes ocms-ns-bg-grow\s*\{([\s\S]*?)\n\}/)![1];
    const scaleValues = [...keyframeBlock.matchAll(/scale\(([\d.]+)\)/g)].map((m) => Number(m[1]));
    expect(scaleValues.length).toBe(2);
    expect(scaleValues.every((v) => v >= 1)).toBe(true);
  });

  it('REAL ADDITION 2026-10-01: explicit z-index layering (.__bg: 0, ::before scrim: 1, .panel: 2) now that there are 3 stacked layers instead of 2', () => {
    const section = getSection('next-steps-grid')!;
    const scrimRule = section.css.match(/\.ocms-next-steps__sticky::before\s*\{([^}]*)\}/)![1];
    expect(scrimRule).toMatch(/z-index:\s*1/);
    const panelRule = section.css.match(/\.ocms-next-steps__panel\s*\{([^}]*)\}/)![1];
    expect(panelRule).toMatch(/z-index:\s*2/);
  });

  it('REAL ADDITION 2026-10-01: .__bg falls back to its settled (scale(1)) state when animation-timeline is unsupported, same as .panel falling back to fully visible', () => {
    const section = getSection('next-steps-grid')!;
    expect(section.css).toMatch(/@supports not \(animation-timeline: view\(\)\) \{[\s\S]*?\.ocms-next-steps__bg \{ transform: scale\(1\); \}/);
  });

  it('REAL ADDITION 2026-10-01: .__bg is hidden on mobile (max-width:700px) and .sticky\'s own plain background-image is restored instead, matching this element\'s pre-existing mobile fallback', () => {
    const section = getSection('next-steps-grid')!;
    const mobileIdx = section.css.lastIndexOf('@media (max-width: 700px)');
    const mobileBlock = section.css.slice(mobileIdx);
    expect(mobileBlock).toMatch(/\.ocms-next-steps__bg \{[^}]*display:\s*none;/);
    expect(mobileBlock).toMatch(/\.ocms-next-steps__sticky \{[^}]*background-image:\s*var\(--ocms-next-steps-bg, none\);/);
  });
});

describe('next-steps-grid — inquiry form mode', () => {
  const inquiry = { returnPath: '/custom', locations: ['Springfield', 'Chicago'], submitText: 'Inquire for Availability' };

  it('renders the inquiry form, with the section heading and background, instead of the cards when an inquiry object is given', () => {
    const html = render({ heading: 'Custom availability is limited.', backgroundUrl: '/site-images/closing.jpg', items: FOUR_ITEMS, inquiry });
    expect(html).toContain('<form class="ocms-inq__form" method="post" action="/api/cms/inquiry">');
    expect(html).toContain('Custom availability is limited.');
    expect(html).toContain("--ocms-inq-bg: url('/site-images/closing.jpg')");
    expect(html).toContain('<option>Springfield</option><option>Chicago</option>');
    expect(html).toContain('name="returnTo" value="/custom"');
    expect(html).not.toContain('ocms-next-steps__card');
  });

  it('resolves a background asset id for the form the same way the card layout does, and prefers a raw url when both are set', () => {
    const viaAsset = render({ backgroundAssetId: 'asset-9', inquiry });
    expect(viaAsset).toContain("--ocms-inq-bg: url('/api/cms/assets/asset-9')");
    const both = render({ backgroundUrl: '/site-images/closing.jpg', backgroundAssetId: 'asset-9', inquiry });
    expect(both).toContain("--ocms-inq-bg: url('/site-images/closing.jpg')");
    expect(both).not.toContain('asset-9');
  });

  it('still renders the cards when there is no inquiry object, or it is not a plain object', () => {
    for (const bad of [undefined, null, 'yes', ['x']]) {
      const html = render({ items: FOUR_ITEMS, inquiry: bad });
      expect(html).toContain('ocms-next-steps__card');
      expect(html).not.toContain('ocms-inq__form');
    }
  });

  it('ships the inquiry form css with the section so the form is styled without a separate section on the page', () => {
    const css = getSection('next-steps-grid')?.css ?? '';
    expect(css).toContain('.ocms-inq__thanks:target');
  });
});
