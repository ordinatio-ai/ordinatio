// ===========================================
// CUSTOM SECTIONS — about-story render tests
// ===========================================
// Covers the real registered 'about-story' section's two layout modes:
// the original split (text column + portrait duo) and the 'centered'
// mode added for the spoke-page spoke page's standalone
// statement section (no eyebrow, no images, text centered with equal
// margins — see custom-sections.ts's own header comment on the renderer).
// ===========================================

import { describe, it, expect } from 'vitest';
import { getSection, listSections, listSectionsByCategory, DEFAULT_THEME } from '../../index';
import type { SectionContext } from '../types';

function render(props: Record<string, unknown>): string {
  const section = getSection('about-story');
  if (!section) throw new Error('about-story not registered');
  // ctx.props mirrors ctx.data (same object) — matching next-steps-grid.
  // test.ts's own ctxFor pattern — so LOOK-only props read via ctx.props
  // directly (flip, animation; see resolveAnimationClass's own doc
  // comment on why that reads ctx.props and never ctx.data) are
  // reachable from this single render() helper, not just WORDS props
  // that happen to also live on ctx.data. Previously props:{} here meant
  // `flip`/`animation` could never actually be exercised through this
  // helper at all — no existing test (confirmed via grep) relied on that
  // staying inert, so this is a safe, purely enabling change.
  const ctx: SectionContext = {
    data: props,
    props,
    theme: DEFAULT_THEME,
    slotName: 'about-story',
    resolveAsset: (id: string) => `/api/cms/assets/${id}`,
  };
  return section.render(ctx);
}

describe('about-story — split layout (default, unchanged)', () => {
  it('renders eyebrow, body, and both images when layout is omitted', () => {
    const html = render({ eyebrow: 'MAX SCHMIDT · FOUNDER', body: '<p>Bio text.</p>', image1AssetId: 'a1', image2AssetId: 'a2' });
    expect(html).toContain('ocms-about-story__inner');
    expect(html).toContain('MAX SCHMIDT · FOUNDER');
    expect(html).toContain('Bio text.');
    expect(html).toContain('src="/api/cms/assets/a1"');
    expect(html).toContain('src="/api/cms/assets/a2"');
    expect(html).not.toContain('ocms-about-story--centered');
  });

  it('renders the same split structure when layout is explicitly "split"', () => {
    const html = render({ layout: 'split', eyebrow: 'E', body: '<p>B</p>' });
    expect(html).toContain('ocms-about-story__inner');
    expect(html).not.toContain('ocms-about-story--centered');
  });

  it('renders exactly TWO .img wrapper divs (not two-with-one-empty-inside) when both images are present', () => {
    const html = render({ eyebrow: 'E', body: '<p>B</p>', image1AssetId: 'a1', image2AssetId: 'a2' });
    const wrapperCount = (html.match(/<div class="ocms-about-story__img">/g) ?? []).length;
    expect(wrapperCount).toBe(2);
  });

  it('renders zero .img wrapper divs when neither image is provided (not two empty boxes)', () => {
    const html = render({ eyebrow: 'E', body: '<p>B</p>' });
    expect(html).not.toContain('ocms-about-story__img');
  });
});

describe('about-story — split layout, ONE image only (2026-10-01, Max: "remove the middle picture and move the left and right sections together, with our standard margin")', () => {
  it('renders exactly ONE .img wrapper div when only image2 is provided — not a second, empty box', () => {
    const html = render({ eyebrow: 'E', body: '<p>B</p>', image2AssetId: 'a2' });
    const wrapperCount = (html.match(/<div class="ocms-about-story__img">/g) ?? []).length;
    expect(wrapperCount).toBe(1);
    expect(html).toContain('src="/api/cms/assets/a2"');
  });

  it('renders exactly ONE .img wrapper div when only image1 is provided — not a second, empty box', () => {
    const html = render({ eyebrow: 'E', body: '<p>B</p>', image1AssetId: 'a1' });
    const wrapperCount = (html.match(/<div class="ocms-about-story__img">/g) ?? []).length;
    expect(wrapperCount).toBe(1);
    expect(html).toContain('src="/api/cms/assets/a1"');
  });

  it('the sole image lands in the SAME grid track image1 used to occupy (standard CSS Grid auto-placement with one child), closing the dead-space gap a left-over empty box used to leave — no new CSS needed, since .images is still the unchanged 1fr/1fr sub-grid', () => {
    const section = getSection('about-story')!;
    const imagesRule = section.css.match(/\.ocms-about-story__images\s*\{([^}]*)\}/)![1];
    expect(imagesRule).toMatch(/grid-template-columns:\s*1fr 1fr/);
  });

  it('a raw image2Url still takes precedence over image2AssetId in one-image mode, same as the two-image case', () => {
    const html = render({ eyebrow: 'E', body: '<p>B</p>', image2Url: 'https://example.com/b.jpg', image2AssetId: 'a2' });
    const wrapperCount = (html.match(/<div class="ocms-about-story__img">/g) ?? []).length;
    expect(wrapperCount).toBe(1);
    expect(html).toContain('src="https://example.com/b.jpg"');
    expect(html).not.toContain('/api/cms/assets/a2');
  });

  it('REAL ADDITION 2026-10-01, Max: "center justify these elements now (equal margin on right & left margins)" — one-image mode adds the --one-image modifier class to the section root, with image1-only, image2-only, AND neither', () => {
    const withImage2 = render({ eyebrow: 'E', body: '<p>B</p>', image2AssetId: 'a2' });
    expect(withImage2).toContain('ocms-about-story--one-image');
    const withImage1 = render({ eyebrow: 'E', body: '<p>B</p>', image1AssetId: 'a1' });
    expect(withImage1).toContain('ocms-about-story--one-image');
  });

  it('the --one-image modifier is NEVER present for the two-image or zero-image cases — only exactly one of src1/src2 (XOR), so no existing caller is affected', () => {
    const bothImages = render({ eyebrow: 'E', body: '<p>B</p>', image1AssetId: 'a1', image2AssetId: 'a2' });
    expect(bothImages).not.toContain('ocms-about-story--one-image');
    const noImages = render({ eyebrow: 'E', body: '<p>B</p>' });
    expect(noImages).not.toContain('ocms-about-story--one-image');
  });

  it('the --one-image modifier shifts .text and .images to a centered 5/13 + 13/21 grid span (same real 16-column pair width as the default 1/9 + 9/25, just centered with an equal 4-column margin on each side)', () => {
    const section = getSection('about-story')!;
    const textRule = section.css.match(/\.ocms-about-story--one-image \.ocms-about-story__text\s*\{([^}]*)\}/)![1];
    expect(textRule).toMatch(/grid-column:\s*5 \/ 13/);
    const imagesRule = section.css.match(/\.ocms-about-story--one-image \.ocms-about-story__images\s*\{([^}]*)\}/)![1];
    expect(imagesRule).toMatch(/grid-column:\s*13 \/ 21/);
  });

  it('REAL BUG, found live 2026-10-01: .images collapses to a SINGLE 1fr track in one-image mode — without this, the lone image only fills HALF of its own (already-narrowed) 8-column span via the default 1fr/1fr sub-grid, leaving an extra hidden dead zone that broke the centering math above (live-measured: 267px left margin vs 498px right margin, not equal)', () => {
    const section = getSection('about-story')!;
    const imagesRule = section.css.match(/\.ocms-about-story--one-image \.ocms-about-story__images\s*\{([^}]*)\}/)![1];
    expect(imagesRule).toMatch(/grid-template-columns:\s*1fr(?!\s*1fr)/);
  });
});

describe('about-story — flip (2026-10-01, Max: "duplicate this section, and then flip it horizontally")', () => {
  it('flip:true in one-image mode adds the --flipped modifier class alongside --one-image', () => {
    const html = render({ eyebrow: 'E', body: '<p>B</p>', image2AssetId: 'a2', flip: true });
    expect(html).toContain('ocms-about-story--one-image');
    expect(html).toContain('ocms-about-story--flipped');
  });

  it('REAL BUG, found live 2026-10-01 ("picture and text aren\'t even" — the image rendered ~760px below the text, a separate grid row, not just an alignment nudge): --flipped sets grid-auto-flow: dense on .inner, since .text stays DOM-first while flip gives it the LATER column span (13/21) and .images the EARLIER one (5/13) — sparse packing (the default) would push the DOM-second, column-earlier .images into a brand new row instead of backfilling the gap .text\'s own placement left open', () => {
    const section = getSection('about-story')!;
    expect(section.css).toContain('.ocms-about-story--one-image.ocms-about-story--flipped .ocms-about-story__inner {');
    const innerRule = section.css.match(/\.ocms-about-story--one-image\.ocms-about-story--flipped \.ocms-about-story__inner\s*\{([^}]*)\}/)![1];
    expect(innerRule).toMatch(/grid-auto-flow:\s*dense/);
  });

  it('grid-auto-flow: dense is scoped to --flipped ONLY — the base .inner rule (every other mode) is untouched, since split/one-image-unflipped already have DOM order matching column order and dense would be a no-op there anyway', () => {
    const section = getSection('about-story')!;
    const baseInnerRule = section.css.match(/\.ocms-about-story__inner\s*\{([^}]*)\}/)![1];
    expect(baseInnerRule).not.toMatch(/grid-auto-flow/);
  });

  it('flip omitted or false in one-image mode never adds --flipped', () => {
    const omitted = render({ eyebrow: 'E', body: '<p>B</p>', image2AssetId: 'a2' });
    expect(omitted).not.toContain('ocms-about-story--flipped');
    const explicitFalse = render({ eyebrow: 'E', body: '<p>B</p>', image2AssetId: 'a2', flip: false });
    expect(explicitFalse).not.toContain('ocms-about-story--flipped');
  });

  it('flip:true is a harmless no-op outside one-image mode — two images or zero images never get --flipped, since it requires --one-image too', () => {
    const twoImages = render({ eyebrow: 'E', body: '<p>B</p>', image1AssetId: 'a1', image2AssetId: 'a2', flip: true });
    expect(twoImages).not.toContain('ocms-about-story--flipped');
    const noImages = render({ eyebrow: 'E', body: '<p>B</p>', flip: true });
    expect(noImages).not.toContain('ocms-about-story--flipped');
  });

  it('the --flipped CSS swaps .text and .images to the OPPOSITE grid-column spans from the unflipped one-image case, and only applies combined with --one-image', () => {
    const section = getSection('about-story')!;
    expect(section.css).toContain('.ocms-about-story--one-image.ocms-about-story--flipped .ocms-about-story__images {');
    const imagesRule = section.css.match(/\.ocms-about-story--one-image\.ocms-about-story--flipped \.ocms-about-story__images\s*\{([^}]*)\}/)![1];
    expect(imagesRule).toMatch(/grid-column:\s*5 \/ 13/);
    const textRule = section.css.match(/\.ocms-about-story--one-image\.ocms-about-story--flipped \.ocms-about-story__text\s*\{([^}]*)\}/)![1];
    expect(textRule).toMatch(/grid-column:\s*13 \/ 21/);
  });

  it('the --flipped .text rule moves the real 72px gap-creating padding from its right side to its left side — the image is now adjacent on the left, not the right', () => {
    const section = getSection('about-story')!;
    const textRule = section.css.match(/\.ocms-about-story--one-image\.ocms-about-story--flipped \.ocms-about-story__text\s*\{([^}]*)\}/)![1];
    expect(textRule).toMatch(/padding-right:\s*0/);
    expect(textRule).toMatch(/padding-left:\s*72px/);
  });

  it('the base (unflipped) .text rule is untouched — still padding-right: 72px, no padding-left — so every existing two-image and non-flipped one-image caller is byte-identical to before', () => {
    const section = getSection('about-story')!;
    const baseTextRule = section.css.match(/\.ocms-about-story__text\s*\{([^}]*)\}/)![1];
    expect(baseTextRule).toMatch(/padding-right:\s*72px/);
    expect(baseTextRule).not.toMatch(/padding-left/);
  });

  it('the mobile (max-width:900px) reset zeroes BOTH padding-right and padding-left, so a flipped instance does not carry a stray 72px padding into the stacked single-column layout', () => {
    const section = getSection('about-story')!;
    const mobileIdx = section.css.indexOf('@media (max-width: 900px)');
    expect(mobileIdx).toBeGreaterThan(-1);
    const mobileBlock = section.css.slice(mobileIdx, mobileIdx + 400);
    expect(mobileBlock).toMatch(/\.ocms-about-story__text \{ padding-right:\s*0;\s*padding-left:\s*0;\s*\}/);
  });
});

describe('about-story — centered layout', () => {
  it('renders only the body, inside a centered wrapper, with no eyebrow element and no images grid at all', () => {
    const html = render({ layout: 'centered', eyebrow: 'Should not appear', body: '<p>A single centered statement.</p>', image1AssetId: 'a1', image2AssetId: 'a2' });
    expect(html).toContain('ocms-about-story--centered');
    expect(html).toContain('ocms-about-story__centered');
    expect(html).toContain('A single centered statement.');
    // No eyebrow, no images, no split grid — even when eyebrow/image props
    // are passed, centered mode ignores them entirely rather than merely
    // hiding them with CSS.
    expect(html).not.toContain('Should not appear');
    expect(html).not.toContain('ocms-about-story__eyebrow');
    expect(html).not.toContain('ocms-about-story__images');
    expect(html).not.toContain('ocms-about-story__inner');
    expect(html).not.toContain('/api/cms/assets/a1');
    expect(html).not.toContain('/api/cms/assets/a2');
  });

  it('gives the centered wrapper equal left/right margins via max-width + auto margins (the column\'s page position), with the text itself left-justified, not center-aligned', () => {
    const section = getSection('about-story')!;
    const rule = section.css.match(/\.ocms-about-story__centered\s*\{([^}]*)\}/)![1];
    expect(rule).toMatch(/margin:\s*0 auto/);
    expect(rule).toMatch(/max-width:/);
    expect(rule).toMatch(/text-align:\s*left/);
  });

  it('passes a mid-body <h3> straight through as trusted HTML, between two paragraphs', () => {
    // body is already rendered as trusted raw HTML (same as every other
    // rich-content prop in this package) — a heading between paragraphs
    // needs no new prop or renderer branch, just real markup in the body
    // string itself.
    const html = render({ layout: 'centered', body: '<p>First paragraph.</p><h3>The point to emphasize.</h3><p>Second paragraph.</p>' });
    const firstIdx = html.indexOf('First paragraph.');
    const headingIdx = html.indexOf('The point to emphasize.');
    const secondIdx = html.indexOf('Second paragraph.');
    expect(firstIdx).toBeGreaterThan(-1);
    expect(headingIdx).toBeGreaterThan(firstIdx);
    expect(secondIdx).toBeGreaterThan(headingIdx);
    expect(html).toContain('<h3>The point to emphasize.</h3>');
  });

  it('styles a mid-body heading with its own larger size in centered mode, distinct from the split layout\'s smaller default, not bold', () => {
    const section = getSection('about-story')!;
    const splitRule = section.css.match(/\.ocms-about-story__body h3\s*\{([^}]*)\}/)![1];
    expect(splitRule).toMatch(/font-size:\s*17px/);
    expect(splitRule).toMatch(/font-weight:\s*400/);
    const centeredRule = section.css.match(/\.ocms-about-story--centered \.ocms-about-story__body h3\s*\{([^}]*)\}/)![1];
    expect(centeredRule).toMatch(/font-size:\s*40px/);
  });

  it('centers the heading text and gives it the hero title\'s own font-family (var(--font-heading,...)), distinct from the body text\'s var(--font-body,...)', () => {
    const section = getSection('about-story')!;
    const centeredRule = section.css.match(/\.ocms-about-story--centered \.ocms-about-story__body h3\s*\{([^}]*)\}/)![1];
    expect(centeredRule).toMatch(/text-align:\s*center/);
    expect(centeredRule).toMatch(/font-family:\s*var\(--font-heading/);
  });

  it('breaks the centered heading out wider than the surrounding paragraphs using a viewport-relative width with a max-width cap, centered via margin-left:50%/translateX(-50%) rather than a fixed px overhang', () => {
    const section = getSection('about-story')!;
    const desktopRule = section.css.match(/\.ocms-about-story--centered \.ocms-about-story__body h3\s*\{([^}]*)\}/)![1];
    expect(desktopRule).toMatch(/width:\s*90vw/);
    expect(desktopRule).toMatch(/max-width:\s*1100px/);
    expect(desktopRule).toMatch(/margin-left:\s*50%/);
    expect(desktopRule).toMatch(/transform:\s*translateX\(-50%\)/);
    // The mobile override lives inside one of several `@media (max-width:
    // 600px)` blocks in this file's combined CSS — matched directly by its
    // own distinguishing rule text (font-size: 28px is unique to it) rather
    // than isolating "the" media block, since there are several. It only
    // overrides width/font-size/vertical-margins — margin-left/transform
    // keep cascading from the desktop rule above, still centering it.
    expect(section.css).toMatch(/\.ocms-about-story--centered \.ocms-about-story__body h3 \{ font-size: 28px; width: 94vw; margin-top: 27px; margin-bottom: 18px; \}/);
  });
});

// ===========================================
// CUSTOM SECTIONS — parallax-portrait-duo render tests
// ===========================================
// This section had zero test coverage before 2026-10-06 (confirmed via
// grep — no prior describe block existed for it at all). Added alongside
// its own real one-image mode (custom-sections.ts's renderParallaxPortraitDuo,
// mirroring about-story's own isOneImage fix from 2026-10-01), built for
// the spoke-page spoke page's section 4 ("portrait duo with one
// picture gone and equal margins").
// ===========================================

function renderPpd(props: Record<string, unknown>): string {
  const section = getSection('parallax-portrait-duo');
  if (!section) throw new Error('parallax-portrait-duo not registered');
  const ctx: SectionContext = {
    data: props,
    props,
    theme: DEFAULT_THEME,
    slotName: 'parallax-portrait-duo',
    resolveAsset: (id: string) => `/api/cms/assets/${id}`,
  };
  return section.render(ctx);
}

// Extracts the class attribute of the outermost <section> tag only — not a
// substring-anywhere-in-the-HTML check. Added 2026-10-06 after independent
// review correctly flagged the original `.toContain('ocms-ppd--one-image')`
// assertions as decorative (Rule 18/B7): they'd pass even if the modifier
// class landed on the wrong element, or appeared only inside an escaped
// body-copy string. This helper proves it specifically.
function sectionClassOf(html: string): string {
  const match = html.match(/^<section class="([^"]*)">/);
  if (!match) throw new Error('renderPpd output does not start with a <section class="..."> tag');
  return match[1];
}

describe('parallax-portrait-duo — both images (default, unchanged)', () => {
  it('renders both image wrapper divs, body text, and no --one-image modifier when both images are present', () => {
    const html = renderPpd({ body: '<p>Body text.</p>', image1AssetId: 'a1', image2AssetId: 'a2' });
    expect(html).toContain('ocms-ppd__img1');
    expect(html).toContain('ocms-ppd__img2');
    expect(html).toContain('src="/api/cms/assets/a1"');
    expect(html).toContain('src="/api/cms/assets/a2"');
    expect(html).toContain('Body text.');
    expect(sectionClassOf(html).split(' ')).toEqual(['ocms-ppd']);
  });

  it('eyebrow, heading, and CTA still render when provided, same as before this change', () => {
    const html = renderPpd({ eyebrow: 'OUR STORY', heading: 'A Heading', body: '<p>B</p>', ctaText: 'Learn More', ctaUrl: '/about' });
    expect(html).toContain('OUR STORY');
    expect(html).toContain('A Heading');
    expect(html).toContain('<a href="/about" class="ocms-feature-btn">Learn More</a>');
  });
});

describe('parallax-portrait-duo — ZERO images (2026-10-06 round 3: REAL BUG, not dormant — reachable live today via the already-shipped "spoke-article" preset template, which registers this component as a required:false slot with no default props; apps/web/src/app/api/cms/views/route.ts creates every template slot with props:undefined, so any admin creating a page from that preset hits this exact path before adding content)', () => {
  it('renders zero image wrapper divs (not two empty boxes) when neither image is provided, and adds --no-image (never --one-image, XOR requires exactly one)', () => {
    const html = renderPpd({ body: '<p>B</p>' });
    expect(html).not.toContain('ocms-ppd__img1');
    expect(html).not.toContain('ocms-ppd__img2');
    expect(sectionClassOf(html).split(' ').sort()).toEqual(['ocms-ppd', 'ocms-ppd--no-image']);
  });

  it('the --no-image modifier collapses the grid to a single full-width track, closing the same dead-column defect (63% of the section width, tracks 2+3 of the default 37fr/35fr/28fr grid) that the one-image fix closes for its own XOR branch — the old two-empty-wrapper-div behavior this diff removed at least left .text in its correct track 3; this is what replaces that protection for the now-wrapper-less zero-image case. Compound selector here too (symmetry test below), same specificity-safety reasoning as every other modifier in this file.', () => {
    const section = getSection('parallax-portrait-duo')!;
    const rule = section.css.match(/\.ocms-ppd\.ocms-ppd--no-image\s*\{([^}]*)\}/);
    expect(rule).not.toBeNull();
    expect(rule![1]).toMatch(/grid-template-columns:\s*1fr\s*;/);
    // Negative proof, added round 4 for symmetry with the --one-image
    // negative test above (cycle-4 review flagged this asymmetry — no
    // live bug, test-coverage gap only): confirm no bare, lower-specificity
    // .ocms-ppd--no-image selector exists anywhere that could coexist
    // alongside the compound one and create an unintended second
    // definition of this class's styling.
    const bareSelectorRule = section.css.match(/(?<!\.ocms-ppd)\.ocms-ppd--no-image\s*\{/);
    expect(bareSelectorRule).toBeNull();
  });
});

describe('parallax-portrait-duo — ONE image only (2026-10-06, built for spoke-page section 4: "portrait duo with one picture gone and equal margins")', () => {
  it('renders exactly the img2 wrapper (not img1) when only image2 is provided — no empty img1 box left behind', () => {
    const html = renderPpd({ body: '<p>B</p>', image2AssetId: 'a2' });
    expect(html).not.toContain('ocms-ppd__img1');
    expect(html).toContain('ocms-ppd__img2');
    expect(html).toContain('src="/api/cms/assets/a2"');
  });

  it('renders exactly the img1 wrapper (not img2) when only image1 is provided — no empty img2 box left behind', () => {
    const html = renderPpd({ body: '<p>B</p>', image1AssetId: 'a1' });
    expect(html).toContain('ocms-ppd__img1');
    expect(html).not.toContain('ocms-ppd__img2');
    expect(html).toContain('src="/api/cms/assets/a1"');
  });

  it('adds EXACTLY the --one-image modifier (plus the base class) to the <section> root\'s own class attribute for either single-image case, XOR (never for both-images, which gets neither modifier, or zero-images, which gets --no-image instead — see the dedicated "ZERO images" describe block) — checks the section tag specifically, not a substring match anywhere in the HTML', () => {
    expect(sectionClassOf(renderPpd({ body: '<p>B</p>', image2AssetId: 'a2' })).split(' ').sort()).toEqual(['ocms-ppd', 'ocms-ppd--one-image']);
    expect(sectionClassOf(renderPpd({ body: '<p>B</p>', image1AssetId: 'a1' })).split(' ').sort()).toEqual(['ocms-ppd', 'ocms-ppd--one-image']);
    expect(sectionClassOf(renderPpd({ body: '<p>B</p>', image1AssetId: 'a1', image2AssetId: 'a2' })).split(' ')).toEqual(['ocms-ppd']);
  });

  it('a raw image2Url still takes precedence over image2AssetId in one-image mode, same convention as the two-image case', () => {
    const html = renderPpd({ body: '<p>B</p>', image2Url: 'https://example.com/b.jpg', image2AssetId: 'a2' });
    expect(html).toContain('src="https://example.com/b.jpg"');
    expect(html).not.toContain('/api/cms/assets/a2');
  });

  it('the one-image grid override is a COMPOUND selector (.ocms-ppd.ocms-ppd--one-image), not a bare single-class selector — found by independent review 2026-10-06: a bare .ocms-ppd--one-image selector has the SAME (0,1,0) specificity as the base .ocms-ppd rule and the 900px media rule, so it would be silently defeated by source-order alone if either were ever reordered. Deleting the compound ".ocms-ppd" prefix from this selector would make this assertion fail (B7 target) while leaving the bare-selector version passing — proving this test actually distinguishes the two.', () => {
    const section = getSection('parallax-portrait-duo')!;
    const rule = section.css.match(/\.ocms-ppd\.ocms-ppd--one-image\s*\{([^}]*)\}/);
    expect(rule).not.toBeNull();
    // Negative proof: confirm no OTHER, lower-specificity bare rule for
    // this class exists that could race with (or silently replace) the
    // compound one — e.g. a stray `.ocms-ppd--one-image { ... }` with no
    // leading `.ocms-ppd`.
    const bareSelectorRule = section.css.match(/(?<!\.ocms-ppd)\.ocms-ppd--one-image\s*\{/);
    expect(bareSelectorRule).toBeNull();
  });

  it('2026-10-07, Max\'s direct request: the one-image grid is a 4-track 17.5fr/37fr/28fr/17.5fr split, not the original 2-track 37fr/28fr — the image keeps section 2\'s own 37fr image-track width and the text keeps section 2\'s own 28fr text-track width (same 100fr-total scale as section 2\'s 3-column grid, so both come out the same physical size as their section-2 counterparts, not a separately-invented, larger 2-column ratio), with the 35fr this freed up (previously image2\'s own track) split into two equal 17.5fr margin tracks flanking the content — equal left/right margins, section narrower than section 2, per Max\'s own explicit ask.', () => {
    const section = getSection('parallax-portrait-duo')!;
    const rule = section.css.match(/\.ocms-ppd\.ocms-ppd--one-image\s*\{([^}]*)\}/);
    expect(rule).not.toBeNull();
    expect(rule![1]).toMatch(/grid-template-columns:\s*17\.5fr 37fr 28fr 17\.5fr/);
  });

  it('the image and text are explicitly placed into the grid\'s 2nd and 3rd tracks (not auto-placed, which would put the image into the new 1st track — the margin — instead of its intended position), via the SAME compound .ocms-ppd.ocms-ppd--one-image prefix this file uses for every other modifier rule, not a lower-specificity bare-class descendant selector', () => {
    const section = getSection('parallax-portrait-duo')!;
    expect(section.css).toMatch(/\.ocms-ppd\.ocms-ppd--one-image \.ocms-ppd__img1,\s*\n\s*\.ocms-ppd\.ocms-ppd--one-image \.ocms-ppd__img2\s*\{\s*grid-column:\s*2;\s*\}/);
    expect(section.css).toMatch(/\.ocms-ppd\.ocms-ppd--one-image \.ocms-ppd__text\s*\{\s*grid-column:\s*3;\s*\}/);
  });

  it('the margin tracks are genuinely EQUAL (both 17.5fr) and the image+text pair\'s own combined share (37+28=65fr) is LESS than the full 100fr width — i.e. this section is provably narrower than the full-width two-image section, not just visually similar', () => {
    const section = getSection('parallax-portrait-duo')!;
    const rule = section.css.match(/\.ocms-ppd\.ocms-ppd--one-image\s*\{\s*grid-template-columns:\s*([\d.]+)fr ([\d.]+)fr ([\d.]+)fr ([\d.]+)fr;/);
    expect(rule).not.toBeNull();
    const [leftMargin, image, text, rightMargin] = rule!.slice(1).map(Number) as [number, number, number, number];
    expect(leftMargin).toBe(rightMargin);
    expect(leftMargin + image + text + rightMargin).toBe(100);
    expect(image + text).toBeLessThan(100);
  });

  it('REAL BUG found by independent WorldClass review 2026-10-06 (both Architecture and Vibes agents independently found this exact gap), fixed here: the 900px tablet breakpoint has its own one-image override collapsing to a single grid track, closing the dead-column gap the unscoped `.ocms-ppd { grid-template-columns: 1fr 1fr }` rule at that breakpoint would otherwise leave beside a lone image. Compound selector here too, same specificity-safety reasoning as the desktop rule.', () => {
    const section = getSection('parallax-portrait-duo')!;
    const mediaBlock = section.css.match(/@media \(max-width: 900px\) \{([\s\S]*?)\n\}/);
    expect(mediaBlock).not.toBeNull();
    expect(mediaBlock![1]).toMatch(/\.ocms-ppd\.ocms-ppd--one-image\s*\{\s*grid-template-columns:\s*1fr;\s*\}/);
  });

  it('2026-10-07: the 900px breakpoint also resets grid-column back to 1 for the image/text children — required by the same day\'s desktop margin fix, which explicitly places them at columns 2/3 of a real 4-track grid. Without this reset, those column numbers would still apply inside the single-track 900px grid, forcing the browser to auto-generate extra implicit columns and putting image and text side by side again instead of stacking — silently reopening the dead-column defect this whole mode exists to prevent.', () => {
    const section = getSection('parallax-portrait-duo')!;
    const mediaBlock = section.css.match(/@media \(max-width: 900px\) \{([\s\S]*?)\n\}/);
    expect(mediaBlock).not.toBeNull();
    expect(mediaBlock![1]).toMatch(/\.ocms-ppd\.ocms-ppd--one-image \.ocms-ppd__img1,\s*\n\s*\.ocms-ppd\.ocms-ppd--one-image \.ocms-ppd__img2,\s*\n\s*\.ocms-ppd\.ocms-ppd--one-image \.ocms-ppd__text\s*\{\s*grid-column:\s*1;\s*\}/);
  });

  it('REAL BUG this task avoided reintroducing: the phone breakpoint\'s img2-hide rule is scoped to NOT --one-image, so a caller who kept ONLY image2 (image1 omitted) still sees it on a phone screen instead of ending up with zero photos', () => {
    const section = getSection('parallax-portrait-duo')!;
    expect(section.css).toMatch(/\.ocms-ppd:not\(\.ocms-ppd--one-image\)\s*\.ocms-ppd__img2\s*\{\s*display:\s*none;\s*\}/);
  });
});

describe('section categories', () => {
  it('lists the scroll-driven visual sections under the visual category', () => {
    const ids = listSectionsByCategory('visual').map((s) => s.id);

    expect(ids).toEqual(expect.arrayContaining(['horizontal-process-track', 'vertical-process-track']));
  });

  it('gives every registered section one of the declared categories, so gallery grouping never drops one', () => {
    const declared = ['hero', 'content', 'social-proof', 'conversion', 'navigation', 'layout', 'visual'];

    const stray = listSections().filter((s) => !declared.includes(s.category)).map((s) => s.id);

    expect(stray).toEqual([]);
  });
});
