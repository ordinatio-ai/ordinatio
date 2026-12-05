// ===========================================
// PHOTO SPLIT REVEAL — render tests
// ===========================================
// Two full-height photos, scroll-pinned: start overlapping near
// center, scroll-animate apart to flush 50/50 halves. Pure choreography
// math is tested in photo-split-reveal/choreography.test.ts (including
// the geometric no-gap proof); this file proves the REAL registered
// renderer + its exported CSS behave correctly (image resolution,
// asset fallback, DOM structure/entrance-animation placement, per-card
// text, and that the generated choreography CSS actually ships as part
// of the section's own CSS).
// ===========================================

import { describe, it, expect } from 'vitest';
import { getSection, DEFAULT_THEME } from '../../index';
import type { SectionContext } from '../types';
import { PHOTO_SPLIT_CHOREOGRAPHY, PHOTO_SPLIT_PANEL_WIDTH_PERCENT, computePhotoSplitStartGeometry } from './photo-split-reveal/choreography';

function ctxFor(props: Record<string, unknown>): SectionContext {
  return {
    data: props,
    props,
    theme: DEFAULT_THEME,
    slotName: 'photo-split-reveal',
    resolveAsset: (id: string) => `/api/cms/assets/${id}`,
  };
}

function render(props: Record<string, unknown>): string {
  const section = getSection('photo-split-reveal');
  if (!section) throw new Error('photo-split-reveal not registered');
  return section.render(ctxFor(props));
}

describe('photo-split-reveal — rendering', () => {
  it('renders both photo panels with direct image URLs', () => {
    const html = render({ leftImageUrl: '/left.jpg', leftAlt: 'Fitting room', rightImageUrl: '/right.jpg', rightAlt: 'Fabric wall' });
    expect(html).toContain('class="ocms-photo-split__photo ocms-photo-split__photo--left"');
    expect(html).toContain('src="/left.jpg"');
    expect(html).toContain('alt="Fitting room"');
    expect(html).toContain('class="ocms-photo-split__photo ocms-photo-split__photo--right"');
    expect(html).toContain('src="/right.jpg"');
    expect(html).toContain('alt="Fabric wall"');
  });

  it('resolves images via asset ID when no direct URL is given', () => {
    const html = render({ leftImageAssetId: 'asset-left-1', rightImageAssetId: 'asset-right-1' });
    expect(html).toContain('src="/api/cms/assets/asset-left-1"');
    expect(html).toContain('src="/api/cms/assets/asset-right-1"');
  });

  it('a direct URL takes priority over an asset ID when both are given', () => {
    const html = render({ leftImageUrl: '/direct.jpg', leftImageAssetId: 'asset-left-1' });
    expect(html).toContain('src="/direct.jpg"');
    expect(html).not.toContain('src="/api/cms/assets/asset-left-1"');
  });

  it('renders no <img> for a side with neither URL nor asset ID, but keeps the panel div', () => {
    const html = render({ leftImageUrl: '/left.jpg' });
    expect(html).toContain('ocms-photo-split__photo--left');
    expect(html).toContain('ocms-photo-split__photo--right');
    expect(html.match(/<img/g)?.length ?? 0).toBe(1);
  });

  it('alt text defaults to empty (decorative) when not supplied', () => {
    const html = render({ leftImageUrl: '/left.jpg', rightImageUrl: '/right.jpg' });
    expect(html).toContain('alt=""');
  });

  it('escapes HTML in alt text', () => {
    const html = render({ leftImageUrl: '/left.jpg', leftAlt: '<script>alert(1)</script>' });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('renders no card text on either side when no left*/right* text field is supplied', () => {
    const html = render({ leftImageUrl: '/left.jpg', rightImageUrl: '/right.jpg' });
    expect(html).not.toContain('ocms-photo-split__photo--has-content');
    expect(html).not.toContain('ocms-photo-split__card-content');
  });

  it('renders LEFT card text, left-justified, when any left* field is supplied — independent of the right side', () => {
    // Redesigned 2026-09-19 (Max: "text fixed to the cards... one left
    // justified and the other right justified") — fully independent
    // per-side field sets, Max's own explicit choice over reusing a
    // single shared set.
    const html = render({ leftImageUrl: '/left.jpg', leftHeading: 'H' });
    expect(html).toContain('class="ocms-photo-split__photo ocms-photo-split__photo--left ocms-photo-split__photo--has-content"');
    expect(html).not.toContain('ocms-photo-split__photo--right ocms-photo-split__photo--has-content');
    expect(html).toContain('class="ocms-photo-split__card-content ocms-photo-split__card-content--left"');
    expect(html).not.toContain('ocms-photo-split__card-content--right');
    expect(html).toContain('class="ocms-photo-split__heading">H<');
  });

  it('renders RIGHT card text, right-justified, independently of the left side', () => {
    const html = render({ rightImageUrl: '/right.jpg', rightHeading: 'H' });
    expect(html).toContain('class="ocms-photo-split__photo ocms-photo-split__photo--right ocms-photo-split__photo--has-content"');
    expect(html).not.toContain('ocms-photo-split__photo--left ocms-photo-split__photo--has-content');
    expect(html).toContain('class="ocms-photo-split__card-content ocms-photo-split__card-content--right"');
    expect(html).not.toContain('ocms-photo-split__card-content--left');
    expect(html).toContain('class="ocms-photo-split__heading">H<');
  });

  it('renders BOTH cards independently when both sides have text, with EVERY field genuinely isolated per side — the whole point of the redesign', () => {
    // WorldClass review (Architecture, sev3): the original version of
    // this test only cross-checked isolation for heading+CTA via
    // indexOf (first-occurrence only, not an occurrence count) — a
    // hypothetical duplication bug (e.g. the right card accidentally
    // ALSO rendering left's heading) would have slipped through
    // undetected, and eyebrow/details/detailsLabel were never exercised
    // with both sides populated at once, so same-field cross-wiring in
    // those 3 fields was untested. Rewritten to populate ALL 6 fields on
    // BOTH sides with distinct, side-tagged values, and to prove — for
    // every single field — that the LEFT value appears in the left
    // card's own text block and NOWHERE in the right's, and vice versa.
    const html = render({
      leftImageUrl: '/left.jpg', leftEyebrow: 'LEFT EYEBROW', leftHeading: 'LEFT HEADING',
      leftDetailsLabel: 'LEFT LABEL', leftDetails: 'LEFT DETAILS', leftCtaText: 'LEFT CTA', leftCtaUrl: '/left-cta',
      rightImageUrl: '/right.jpg', rightEyebrow: 'RIGHT EYEBROW', rightHeading: 'RIGHT HEADING',
      rightDetailsLabel: 'RIGHT LABEL', rightDetails: 'RIGHT DETAILS', rightCtaText: 'RIGHT CTA', rightCtaUrl: '/right-cta',
    });
    expect(html).toContain('class="ocms-photo-split__card-content ocms-photo-split__card-content--left"');
    expect(html).toContain('class="ocms-photo-split__card-content ocms-photo-split__card-content--right"');
    // card-content--left is rendered before card-content--right in real
    // DOM order (see the render function) — splitting the HTML at that
    // boundary cleanly separates each card's own textual content.
    const rightCardIndex = html.indexOf('ocms-photo-split__card-content--right');
    const leftBlock = html.slice(0, rightCardIndex);
    const rightBlock = html.slice(rightCardIndex);
    const fieldPairs: Array<[string, string]> = [
      ['LEFT EYEBROW', 'RIGHT EYEBROW'],
      ['LEFT HEADING', 'RIGHT HEADING'],
      ['LEFT LABEL', 'RIGHT LABEL'],
      ['LEFT DETAILS', 'RIGHT DETAILS'],
      ['LEFT CTA', 'RIGHT CTA'],
      ['/left-cta', '/right-cta'],
    ];
    for (const [leftValue, rightValue] of fieldPairs) {
      expect(leftBlock, `${leftValue} must appear in the left card's own block`).toContain(leftValue);
      expect(rightBlock, `${leftValue} must NOT leak into the right card's block`).not.toContain(leftValue);
      expect(rightBlock, `${rightValue} must appear in the right card's own block`).toContain(rightValue);
      expect(leftBlock, `${rightValue} must NOT leak into the left card's block`).not.toContain(rightValue);
    }
  });

  it('a LONE leftDetailsLabel (no other left* field) still renders — regression guard, matches this section\'s own established detailsLabel-inclusion precedent', () => {
    const html = render({ leftImageUrl: '/left.jpg', leftDetailsLabel: 'Location' });
    expect(html).toContain('class="ocms-photo-split__card-content ocms-photo-split__card-content--left"');
    expect(html).toContain('class="ocms-photo-split__details-label">Location<');
  });

  it('does NOT render a card for a bare leftCtaUrl with no leftCtaText — ctaUrl alone renders nothing, matches the right side too', () => {
    const leftHtml = render({ leftImageUrl: '/left.jpg', leftCtaUrl: '/somewhere' });
    expect(leftHtml).not.toContain('ocms-photo-split__photo--has-content');
    expect(leftHtml).not.toContain('ocms-photo-split__card-content');
    const rightHtml = render({ rightImageUrl: '/right.jpg', rightCtaUrl: '/somewhere' });
    expect(rightHtml).not.toContain('ocms-photo-split__photo--has-content');
    expect(rightHtml).not.toContain('ocms-photo-split__card-content');
  });

  it('renders every left* text field (eyebrow, heading, details/detailsLabel, CTA) when all are supplied', () => {
    const html = render({
      leftEyebrow: 'THE ATELIER',
      leftHeading: 'Where precision\nand imagination meet.',
      leftDetailsLabel: 'Location',
      leftDetails: 'Springfield, Michigan',
      leftCtaText: 'Book a Fitting',
      leftCtaUrl: 'https://booking.example.com/book/max',
    });
    expect(html).toContain('class="ocms-feature-eyebrow ocms-photo-split__eyebrow">THE ATELIER<');
    expect(html).toContain('Where precision\nand imagination meet.');
    expect(html).toContain('class="ocms-photo-split__details-label">Location<');
    expect(html).toContain('class="ocms-photo-split__details">Springfield, Michigan<');
    expect(html).toContain('href="https://booking.example.com/book/max"');
    expect(html).toContain('>Book a Fitting<');
  });

  it('renders every right* text field the same way as left*', () => {
    const html = render({
      rightEyebrow: 'THE ATELIER',
      rightHeading: 'Where precision\nand imagination meet.',
      rightDetailsLabel: 'Location',
      rightDetails: 'Springfield, Michigan',
      rightCtaText: 'Book a Fitting',
      rightCtaUrl: 'https://booking.example.com/book/max',
    });
    expect(html).toContain('class="ocms-feature-eyebrow ocms-photo-split__eyebrow">THE ATELIER<');
    expect(html).toContain('Where precision\nand imagination meet.');
    expect(html).toContain('class="ocms-photo-split__details-label">Location<');
    expect(html).toContain('class="ocms-photo-split__details">Springfield, Michigan<');
    expect(html).toContain('href="https://booking.example.com/book/max"');
    expect(html).toContain('>Book a Fitting<');
  });

  it('heading renders as a plain div, NOT an h1 — matches showroom-banner, not a page-level hero', () => {
    // WorldClass review (both agents independently): the first version
    // used <h1>, which this section's own cited precedent (showroom-
    // banner, a `category: 'content'` sibling meant to be composed
    // anywhere on a page alongside a real hero) does NOT do — a real
    // duplicate-H1 risk on any page that already has its own hero h1
    // elsewhere, which the atelier page (this section's real target) does.
    const html = render({ leftHeading: 'Test Heading' });
    expect(html).not.toContain('<h1');
    expect(html).toContain('<div class="ocms-photo-split__heading">Test Heading</div>');
  });

  it('heading does NOT carry the shared ocms-feature-heading class — self-contained, no cross-module cascade dependency', () => {
    // WorldClass cycle-2 review (Architecture, sev5): the prior version
    // reused feature-sections.ts's shared .ocms-feature-heading class for
    // font-size/letter-spacing base values, then overrode both at equal
    // specificity (0,1,0 vs 0,1,0) — safe ONLY because showroom-banner
    // (the section that pattern was copied from) lives in the SAME CSS
    // string as the shared class, guaranteeing source-order precedence.
    // This section is a separate, disjoint CSS module (custom-sections.ts)
    // — a real page placing it before any reference design section could flip
    // that order and silently lose the override. Fixed by dropping the
    // shared class entirely and making the section's own rule
    // self-contained (own font-weight/line-height too, not just
    // font-size/letter-spacing).
    const html = render({ leftHeading: 'Test Heading' });
    expect(html).not.toContain('ocms-feature-heading');
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    const headingRule = section.css.match(/\.ocms-photo-split__heading\s*\{([^}]*)\}/)![1];
    expect(headingRule, 'must declare its own font-weight, not inherit it from a shared class').toMatch(/font-weight:\s*400/);
    expect(headingRule, 'must declare its own line-height, not inherit it from a shared class').toMatch(/line-height:\s*1\.05/);
  });

  it('each card\'s text appears AFTER its own photo\'s <img> in real DOM order — a natural sequential structure, no reorder hack needed (unlike the prior centered-text version)', () => {
    // Redesigned 2026-09-19: card-content is a real DOM SIBLING of its
    // own photo (not nested inside it, see the next test) — there is no
    // more cross-photo WCAG-order concern to work around either way:
    // this test proves the new structure is genuinely sequential per
    // side, immediately following its own photo.
    const html = render({ leftImageUrl: '/left.jpg', rightImageUrl: '/right.jpg', leftHeading: 'H' });
    const leftPhotoIndex = html.indexOf('ocms-photo-split__photo--left');
    const leftImgIndex = html.indexOf('src="/left.jpg"');
    const leftCardIndex = html.indexOf('ocms-photo-split__card-content--left');
    expect(leftPhotoIndex).toBeLessThan(leftImgIndex);
    expect(leftImgIndex).toBeLessThan(leftCardIndex);
  });

  it('card-content is a SIBLING of its photo panel, NOT a DOM child of it — the real fix for a cross-panel stacking-context bug WorldClass review found', () => {
    // WorldClass review (Architecture, sev7): an earlier version nested
    // card-content INSIDE its own .photo panel, reasoning it would
    // "inherit the panel's own transform automatically." True for
    // motion, but per the CSS Transforms spec a non-'none' computed
    // transform (which .photo always has, via this section's own
    // scroll-driven animation) creates its OWN stacking context — so a
    // NESTED card-content's z-index would only ever be compared WITHIN
    // that one panel, never against the OTHER panel, letting the
    // later-painted photo visually cover the other's text during their
    // real overlap window. Fixed by making card-content a sibling
    // instead (see custom-sections.ts's own doc comment on
    // .ocms-photo-split__card-content for the full stacking-context
    // derivation). This test proves the DOM shape directly: the photo
    // div's own closing tag must appear BEFORE card-content opens —
    // i.e. exactly one <div> is closed between them (the photo itself),
    // not left open around card-content the way a nested structure would.
    const html = render({ leftImageUrl: '/left.jpg', leftHeading: 'H' });
    const photoOpenIndex = html.indexOf('ocms-photo-split__photo--left');
    const cardOpenIndex = html.indexOf('ocms-photo-split__card-content--left');
    const between = html.slice(photoOpenIndex, cardOpenIndex);
    // A nested structure would have card-content's opening <div> appear
    // BEFORE the photo's own closing </div> — i.e. zero </div> between
    // them. A sibling structure closes the photo div first.
    const closingDivCount = (between.match(/<\/div>/g) ?? []).length;
    expect(closingDivCount, 'the photo div must be closed before card-content opens — proves sibling, not nested, structure').toBeGreaterThanOrEqual(1);
  });

  it('escapes HTML in every left* and right* text field', () => {
    const payload = '<script>alert(1)</script>';
    const escaped = '&lt;script&gt;';
    expect(render({ leftEyebrow: payload })).toContain(escaped);
    expect(render({ leftHeading: payload })).toContain(escaped);
    expect(render({ leftDetails: payload })).toContain(escaped);
    expect(render({ leftDetailsLabel: payload })).toContain(escaped);
    expect(render({ leftCtaText: payload })).toContain(escaped);
    expect(render({ leftCtaText: 'Book', leftCtaUrl: `"><script>alert(1)</script>` })).not.toContain('<script>alert(1)</script>');
    expect(render({ rightEyebrow: payload })).toContain(escaped);
    expect(render({ rightHeading: payload })).toContain(escaped);
    expect(render({ rightDetails: payload })).toContain(escaped);
    expect(render({ rightDetailsLabel: payload })).toContain(escaped);
    expect(render({ rightCtaText: payload })).toContain(escaped);
    expect(render({ rightCtaText: 'Book', rightCtaUrl: `"><script>alert(1)</script>` })).not.toContain('<script>alert(1)</script>');
  });

  it('the entrance-animation class lands on __inner, NOT the section root — matches showroom-banner precedent', () => {
    // WorldClass review (Architecture cycle 1) found the first version
    // put animationClass directly on the position:sticky wrapper element
    // (since removed — see custom-sections.ts's own header comment,
    // 2026-09-23, Max: "don't make it sticky"), an untested combination
    // with the section's own independent choreography and no precedent
    // anywhere else in this codebase. Fixed to match showroom-banner's
    // own convention (animationClass on a plain child, never the element
    // that also needs to clip it). This test fails if that regresses.
    const html = render({ leftImageUrl: '/left.jpg' });
    const sectionOpenTag = html.match(/<section class="ocms-photo-split[^>]*>/)![0];
    expect(sectionOpenTag).toBe('<section class="ocms-photo-split">');
    expect(html).toMatch(/<div class="ocms-photo-split__inner[^"]*">/);
  });
});

describe('photo-split-reveal — CSS geometry and choreography', () => {
  it('GEOMETRY PROOF: the rendered CSS starts each panel pulled in toward the section center (overlapping) and ends flush at the section edges, with zero gap/overlap at rest', () => {
    // Extracts the ACTUAL shipped translateX start values from the
    // generated CSS (not the spec constant directly) so this test would
    // catch a future edit that changes the CSS generator without
    // updating the spec, or vice versa.
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    const leftFromMatch = section.css.match(/@keyframes ocms-photo-split-slide-left \{\s*from \{ transform: translateX\((-?\d+(?:\.\d+)?)%\); \}/);
    const rightFromMatch = section.css.match(/@keyframes ocms-photo-split-slide-right \{\s*from \{ transform: translateX\((-?\d+(?:\.\d+)?)%\); \}/);
    expect(leftFromMatch).not.toBeNull();
    expect(rightFromMatch).not.toBeNull();
    const leftStart = Number(leftFromMatch![1]);
    const rightStart = Number(rightFromMatch![1]);
    // The whole point of the requested effect: a REAL overlap at start,
    // not a zero-motion no-op.
    expect(leftStart, 'left panel must start shifted INWARD (positive translateX) to genuinely overlap').toBeGreaterThan(0);
    expect(rightStart, 'right panel must start shifted INWARD (negative translateX) to genuinely overlap').toBeLessThan(0);
    expect(leftStart, 'left/right start shifts must be equal in magnitude (a centered pair)').toBeCloseTo(-rightStart, 8);
    // Both keyframes resolve to translateX(0) — flush at rest, unconditionally.
    expect(section.css).toContain('to   { transform: translateX(0%); }');
    const restZeroCount = section.css.match(/to\s*\{\s*transform:\s*translateX\(0%\);\s*\}/g)?.length ?? 0;
    expect(restZeroCount, 'both panels must resolve to translateX(0) at rest').toBe(2);
  });

  it('each photo panel has a FIXED 50% resting width, 100% height, absolutely positioned, based at its own outer edge — width itself never animates', () => {
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    const photoRule = section.css.match(/\.ocms-photo-split__photo\s*\{([^}]*)\}/)![1];
    // Cross-references PHOTO_SPLIT_PANEL_WIDTH_PERCENT rather than a
    // second hardcoded '50%' literal — the whole flush-at-rest geometric
    // guarantee (computePhotoSplitStartGeometry) depends on the actual
    // rendered panel width matching that constant exactly; this test
    // would fail if the two silently drifted apart.
    expect(photoRule).toMatch(new RegExp(`width:\\s*${PHOTO_SPLIT_PANEL_WIDTH_PERCENT}%`));
    expect(photoRule).toMatch(/height:\s*100%/);
    expect(photoRule).toMatch(/position:\s*absolute/);
    const leftRule = section.css.match(/\.ocms-photo-split__photo--left\s*\{([^}]*)\}/)![1];
    expect(leftRule).toMatch(/left:\s*0/);
    const rightRule = section.css.match(/\.ocms-photo-split__photo--right\s*\{([^}]*)\}/)![1];
    expect(rightRule).toMatch(/right:\s*0/);
    // No `width` keyframe should exist anywhere — this section no
    // longer animates width at all (a deliberate change from an earlier
    // version), only transform.
    expect(section.css).not.toMatch(/@keyframes[^{]*\{\s*from\s*\{\s*width:/);
  });

  it('includes the real generated choreography CSS (view-timeline + both translateX keyframes)', () => {
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    expect(section.css).toContain(
      `${PHOTO_SPLIT_CHOREOGRAPHY.containerSelector} { view-timeline: ${PHOTO_SPLIT_CHOREOGRAPHY.timelineName} block; }`,
    );
    const geometry = computePhotoSplitStartGeometry(PHOTO_SPLIT_CHOREOGRAPHY.overlapPercent);
    expect(section.css).toContain(`from { transform: translateX(${geometry.leftStartTranslatePercent}%); }`);
    expect(section.css).toContain(`from { transform: translateX(${geometry.rightStartTranslatePercent}%); }`);
  });

  it('mobile media query disables the animation and stacks the photos vertically via __inner', () => {
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    const mobileBlockMatch = section.css.match(/@media \(max-width: 600px\) \{([\s\S]*?)\n\}/);
    expect(mobileBlockMatch).not.toBeNull();
    const mobileBlock = mobileBlockMatch![1];
    expect(mobileBlock).toMatch(/__inner\s*\{[^}]*flex-direction:\s*column/);
    expect(mobileBlock).toMatch(/animation:\s*none/);
  });

  it('the section root (NOT __inner) clips overflow — regression guard for the entrance-animation bleed bug', () => {
    // Corrected 2026-09-19 (WorldClass review, Architecture): overflow
    // only clips an element's OWN descendants relative to ITS OWN box —
    // it does nothing to constrain the element itself from rendering
    // outside its PARENT's box when the element is transformed. The
    // entrance-animation class (optionalProps includes 'animation';
    // slide-left/slide-right apply a real translateX during the entry
    // window) is applied directly to __inner ITSELF, so the ancestor
    // that actually needs to clip a transformed __inner is __inner's
    // PARENT — the section root (formerly a separate .sticky wrapper,
    // removed 2026-09-23 when the section stopped being scroll-pinned —
    // Max: "don't make it sticky" — but the same clipping responsibility
    // carried over onto .inner's new real parent) — not __inner. An
    // earlier version of this test (and the code it guarded) put clip on
    // the wrong element, which provided zero real protection despite
    // reading as if it did.
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    // Comments stripped first (matches navigation.test.ts's own established
    // technique) — this section's real CSS comments discuss "overflow:
    // hidden/scroll/auto" in prose, which would otherwise pollute a raw
    // substring match on the un-stripped rule text.
    const strippedCss = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rootRule = strippedCss.match(/\.ocms-photo-split\s*\{([^}]*)\}/)![1];
    expect(rootRule).toMatch(/overflow:\s*clip/);
    expect(rootRule).not.toMatch(/overflow:\s*hidden/);
    const innerRule = strippedCss.match(/\.ocms-photo-split__inner\s*\{([^}]*)\}/)![1];
    expect(innerRule, '__inner itself has no own overflow declaration — it never needed one').not.toMatch(/overflow:/);
  });

  it('is NOT scroll-pinned — no position:sticky anywhere in this section\'s CSS, and no artificial extra scroll-height on the section root, matching Max\'s explicit "don\'t make it sticky" request', () => {
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    // Comments stripped first — this section's real CSS comments discuss
    // the REMOVED position:sticky mechanism in prose (documenting why it
    // was taken out), which would otherwise falsely fail this exact check.
    const strippedCss = section.css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(strippedCss).not.toMatch(/position:\s*sticky/);
    const rootRule = strippedCss.match(/\.ocms-photo-split\s*\{([^}]*)\}/)![1];
    // A natural 100vh/100svh band, not the old 220vh-tall pin runway.
    expect(rootRule).toMatch(/height:\s*100vh/);
    expect(rootRule).toMatch(/height:\s*100svh/);
    expect(strippedCss).not.toMatch(/220vh/);
    // The DOM structure itself has no separate sticky wrapper anymore —
    // __inner is a direct child of the section root.
    const html = render({ leftImageUrl: '/left.jpg' });
    expect(html).not.toContain('ocms-photo-split__sticky');
    expect(html).toMatch(/<section class="ocms-photo-split">\s*<div class="ocms-photo-split__inner/);
  });

  it('each photo\'s object-position is anchored toward its own resting outer edge, not centered', () => {
    // Purely a framing choice now (see custom-sections.ts's own comment
    // on this rule) — under the current translateX-only technique each
    // panel's WIDTH is fixed throughout (never animated), so
    // object-fit:cover's crop is a single, constant computation with no
    // de-zoom risk to mitigate. Neither panel edge is actually fixed in
    // POSITION during the animation (both slide via transform), only
    // the crop anchor point within each panel's own box is chosen
    // toward the edge each photo will face once flush at rest.
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    const leftImgRule = section.css.match(/\.ocms-photo-split__photo--left img\s*\{([^}]*)\}/)![1];
    expect(leftImgRule).toMatch(/object-position:\s*left center/);
    const rightImgRule = section.css.match(/\.ocms-photo-split__photo--right img\s*\{([^}]*)\}/)![1];
    expect(rightImgRule).toMatch(/object-position:\s*right center/);
  });

  it('the scrim is scoped to each photo panel itself (::after, bounded to that panel\'s own box) — it can never paint over the exposed cream background margins during the reveal', () => {
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    expect(section.css).not.toMatch(/\.ocms-photo-split__overlay\b/);
    expect(section.css).toMatch(/\.ocms-photo-split__photo--left\.ocms-photo-split__photo--has-content::after\s*\{/);
    expect(section.css).toMatch(/\.ocms-photo-split__photo--right\.ocms-photo-split__photo--has-content::after\s*\{/);
    const leftAfterRule = section.css.match(/\.ocms-photo-split__photo--left\.ocms-photo-split__photo--has-content::after\s*\{([^}]*)\}/)![1];
    // inset:0 here resolves against the ::after's own containing block —
    // .photo--left itself (position:absolute) — not the section, so this
    // is bounded to the panel by construction, not by convention.
    expect(leftAfterRule).toMatch(/position:\s*absolute/);
    expect(leftAfterRule).toMatch(/inset:\s*0/);
  });

  it('the scrim is gated per-side behind --has-content on THAT SAME .photo element — EVERY occurrence of the ::after selectors anywhere in the CSS is scoped, not just the ones this test happens to look for', () => {
    // WorldClass review lineage: an earlier version of this gating test
    // (when the scrim was gated by a SECTION-level --has-content
    // ancestor) used a negative-lookbehind regex proven to be a false
    // negative by construction. Redesigned 2026-09-19: gating moved from
    // the section root to a modifier class on each individual
    // .photo--left/--right element (each side is now independently
    // gated, since each side's text is independent) — re-derived the
    // same structural check for the new scoping: find every raw
    // occurrence of the bare ::after selector substring anywhere in the
    // CSS, and require it to be immediately preceded by
    // .photo--left.photo--has-content (or --right, respectively) — a
    // check immune to declaration order or rule structure.
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    // Splits the whole CSS on '{' — the text immediately before each
    // brace is that rule's own real selector line (comments never
    // contain a following '{', so this can't be fooled by prose
    // mentioning "::after"). Robust to combined-vs-separate selector
    // lists and to declaration order inside the rule, unlike a
    // character-offset/lookbehind regex.
    const ruleHeaders = section.css.split('{').slice(0, -1).map((chunk) => {
      const lines = chunk.split('\n');
      return lines[lines.length - 1];
    });
    for (const side of ['left', 'right'] as const) {
      const matching = ruleHeaders.filter((header) => header.includes(`photo-split__photo--${side}`) && header.includes('::after'));
      expect(matching.length, `expected at least one ::after rule for ${side}`).toBeGreaterThan(0);
      for (const header of matching) {
        expect(header, `rule "${header.trim()}" must be gated behind photo--has-content`).toContain('photo-split__photo--has-content');
      }
    }
  });

  it('each panel\'s own gradient is darkest at its OWN OUTER edge (where the text now sits), not its inner/seam edge — re-anchored 2026-09-19 for the per-card text redesign', () => {
    // Left panel's text is left-justified, anchored toward its own LEFT
    // (outer) edge — a `linear-gradient(to right, ...)` puts its 0% stop
    // (darkest) at the left and fades toward the right (seam) edge,
    // matching that. Right panel is the mirror image. This is the
    // REVERSE of the prior centered-text version's own scrim direction
    // (which needed darkest at the SEAM, since text used to sit there) —
    // a real, deliberate flip, not an accidental regression, verified
    // here so a future edit can't silently un-flip it back.
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    const leftAfterRule = section.css.match(/\.ocms-photo-split__photo--left\.ocms-photo-split__photo--has-content::after\s*\{([^}]*)\}/)![1];
    expect(leftAfterRule).toMatch(/linear-gradient\(to right,/);
    const rightAfterRule = section.css.match(/\.ocms-photo-split__photo--right\.ocms-photo-split__photo--has-content::after\s*\{([^}]*)\}/)![1];
    expect(rightAfterRule).toMatch(/linear-gradient\(to left,/);
    // Both gradients must genuinely darken toward their 0% stop, not the
    // reverse — a swapped stop order on either panel would pass a bare
    // "contains linear-gradient" check unchanged.
    for (const rule of [leftAfterRule, rightAfterRule]) {
      const stops = [...rule.matchAll(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)\s*(\d+)%/g)]
        .map((m) => ({ alpha: Number(m[1]), offset: Number(m[2]) }));
      expect(stops.length, 'expected at least 2 gradient stops').toBeGreaterThanOrEqual(2);
      const [first, second] = stops;
      expect(first.offset, 'first stop must be the one closer to the outer edge (lower %)').toBeLessThan(second.offset);
      expect(first.alpha, 'the stop closer to the outer edge must be darker (higher alpha) than the seam-side stop').toBeGreaterThan(second.alpha);
    }
  });

  it('the two panels\' gradients are exact mirror images — same intensity on both sides, only direction differs', () => {
    // A future edit that intensified one panel's scrim without the
    // other would pass every prior test without this one.
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    const leftAfterRule = section.css.match(/\.ocms-photo-split__photo--left\.ocms-photo-split__photo--has-content::after\s*\{([^}]*)\}/)![1];
    const rightAfterRule = section.css.match(/\.ocms-photo-split__photo--right\.ocms-photo-split__photo--has-content::after\s*\{([^}]*)\}/)![1];
    const parseStops = (rule: string) => [...rule.matchAll(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)\s*(\d+)%/g)]
      .map((m) => ({ alpha: Number(m[1]), offset: Number(m[2]) }));
    const leftStops = parseStops(leftAfterRule);
    const rightStops = parseStops(rightAfterRule);
    expect(leftStops).toEqual(rightStops);
  });

  it('the scrim IS disabled on mobile — card-content is back to an in-flow block there, not an overlay, so there is nothing left to scrim', () => {
    // WorldClass review (both agents independently, sev8/sev6-7): an
    // intermediate version of this section claimed the scrim needed NO
    // mobile override, reasoning card-content stayed "scoped to its own
    // single photo" there — false for the SIBLING architecture
    // (card-content is a sibling of .photo, not nested inside it; see
    // custom-sections.ts's own doc comments on both
    // .ocms-photo-split__card-content and the @media block for the
    // full, corrected story). Once card-content is genuinely fixed to
    // render as its own in-flow block on mobile (not overlaid on a
    // photo), the scrim would only needlessly darken the photo
    // underneath — so it goes back to being explicitly disabled there,
    // exactly as it was before the per-card redesign, for the same reason.
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    const mobileBlockMatch = section.css.match(/@media \(max-width: 600px\) \{([\s\S]*?)\n\}/);
    expect(mobileBlockMatch).not.toBeNull();
    const mobileBlock = mobileBlockMatch![1];
    expect(mobileBlock).toMatch(/__photo--left\.ocms-photo-split__photo--has-content::after\s*\{\s*display:\s*none/);
    expect(mobileBlock).toMatch(/__photo--right\.ocms-photo-split__photo--has-content::after\s*\{\s*display:\s*none/);
  });

  it('card-content is taken OUT of position:absolute on mobile — a real, live-reachable bug WorldClass review found and fixed', () => {
    // WorldClass review (both agents independently, sev8, the dominant
    // finding of this whole review round): card-content is a SIBLING of
    // .photo (the sev7 stacking-context fix, see custom-sections.ts's
    // own doc comment) — so on mobile, where .photo switches to
    // position:relative and .inner becomes a stacked flex column, an
    // UNCONDITIONAL position:absolute; top:0 on card-content resolves
    // against .inner itself, not any one specific photo. Both
    // card-content--left and card-content--right would land stacked at
    // the very top of the section (over the FIRST photo only), with
    // card-content--right's text nowhere near the actual second photo —
    // live-reachable through this section's own real shipped defaults
    // (apps/web/src/lib/cms/section-defaults.ts sets BOTH sides' text
    // simultaneously). Fixed by taking card-content out of
    // position:absolute on mobile entirely, letting it land as its own
    // real flex item immediately after its own photo (DOM order: photo-
    // left, card-content-left, photo-right, card-content-right).
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    const mobileBlockMatch = section.css.match(/@media \(max-width: 600px\) \{([\s\S]*?)\n\}/);
    expect(mobileBlockMatch).not.toBeNull();
    const mobileBlock = mobileBlockMatch![1];
    expect(mobileBlock).toMatch(/__card-content\s*\{[^}]*position:\s*relative/);
    expect(mobileBlock).not.toMatch(/__card-content\s*\{[^}]*position:\s*absolute/);
    expect(mobileBlock).toMatch(/__card-content\s*\{[^}]*width:\s*100%/);
  });

  it('card-content\'s scroll-driven animation is ALSO reset to none on mobile — it no longer inherits the reset via DOM nesting, so it needs its own', () => {
    // WorldClass review (Vibes, sev6-7): card-content now carries its
    // OWN copy of the same translateX animation as its photo (the sev7
    // fix's own mechanism, css.ts), so on mobile it needs its OWN
    // animation:none too — it can no longer rely on inheriting the
    // reset from a parent .photo the way a nested descendant would have.
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    const mobileBlockMatch = section.css.match(/@media \(max-width: 600px\) \{([\s\S]*?)\n\}/);
    expect(mobileBlockMatch).not.toBeNull();
    const mobileBlock = mobileBlockMatch![1];
    expect(mobileBlock).toMatch(/__card-content\s*\{[^}]*animation:\s*none/);
  });

  it('mobile keeps each side\'s own justification (left stays left-justified, right stays right-justified) — a deliberate choice, not an accidental byproduct', () => {
    // WorldClass round-3 review (both agents independently, sev2): the
    // mobile block reset position/animation/background/color but never
    // explicitly decided whether align-items/text-align (set only by
    // the --left/--right modifier rules) should carry over to mobile or
    // reset to a shared value — an undisclosed, untested byproduct
    // rather than a choice, the same "authored for one layout context,
    // never re-examined for the other" shape as the two real bugs this
    // section's history already produced. Resolved as deliberate: Max's
    // own original request ("Let's make one left justified and the
    // other right justified") named no viewport exception, so each
    // side's own justification is kept on mobile too — this test proves
    // it's genuinely still in effect there (the modifier rules aren't
    // overridden/reset inside the mobile block), not merely absent from
    // the diff by omission.
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    const mobileBlockMatch = section.css.match(/@media \(max-width: 600px\) \{([\s\S]*?)\n\}/);
    expect(mobileBlockMatch).not.toBeNull();
    const mobileBlock = mobileBlockMatch![1];
    expect(mobileBlock, 'mobile must not reset --left/--right alignment to a shared value').not.toMatch(/card-content--(left|right)\s*\{[^}]*(align-items|text-align)/);
    // Also checks the BASE .card-content rule inside the mobile block —
    // not just the --left/--right modifiers. A mutation-verified gap:
    // adding align-items/text-align to the base rule INSIDE the mobile
    // block would override the modifiers via source order (the mobile
    // block is always concatenated after the desktop modifier rules),
    // regardless of equal selector specificity — the check above alone
    // would miss that, since it only inspects the modifier selectors.
    const mobileBaseCardContentRule = mobileBlock.match(/\.ocms-photo-split__card-content(?!--)\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(mobileBaseCardContentRule, 'the base .card-content rule inside the mobile block must not declare alignment either').not.toMatch(/align-items|text-align/);
    // And the desktop modifier rules (outside the mobile block) still
    // declare the real alignment values that therefore remain in effect.
    const leftModifierRule = section.css.match(/\.ocms-photo-split__card-content--left\s*\{([^}]*)\}/)![1];
    expect(leftModifierRule).toMatch(/align-items:\s*flex-start/);
    const rightModifierRule = section.css.match(/\.ocms-photo-split__card-content--right\s*\{([^}]*)\}/)![1];
    expect(rightModifierRule).toMatch(/align-items:\s*flex-end/);
  });

  it('mobile explicitly resets z-index to auto — the base rule\'s z-index:2 exists to out-rank the photos during their desktop overlap, which cannot happen on the stacked mobile layout', () => {
    // WorldClass round-3 review (both agents independently, sev2): a
    // silent, unaddressed z-index:2 leftover on mobile is harmless
    // (nothing overlaps in the stacked flex column) but was flagged as
    // exactly the kind of undisclosed leftover this section's own
    // history keeps producing. Reset explicitly rather than left inert,
    // so a future reader never has to re-derive whether it matters.
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    const mobileBlockMatch = section.css.match(/@media \(max-width: 600px\) \{([\s\S]*?)\n\}/);
    expect(mobileBlockMatch).not.toBeNull();
    const mobileBlock = mobileBlockMatch![1];
    expect(mobileBlock).toMatch(/__card-content\s*\{[^}]*z-index:\s*auto/);
  });

  it('pointer-events are contained: .card-content itself is none, only the CTA link is auto', () => {
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    const contentRule = section.css.match(/\.ocms-photo-split__card-content\s*\{([^}]*)\}/)![1];
    expect(contentRule).toMatch(/pointer-events:\s*none/);
    const btnLinkRule = section.css.match(/\.ocms-photo-split__btn a\s*\{([^}]*)\}/)![1];
    expect(btnLinkRule).toMatch(/pointer-events:\s*auto/);
  });

  it('the left card-content is left-justified and the right card-content is right-justified', () => {
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    const leftModifierRule = section.css.match(/\.ocms-photo-split__card-content--left\s*\{([^}]*)\}/)![1];
    expect(leftModifierRule).toMatch(/align-items:\s*flex-start/);
    expect(leftModifierRule).toMatch(/text-align:\s*left/);
    const rightModifierRule = section.css.match(/\.ocms-photo-split__card-content--right\s*\{([^}]*)\}/)![1];
    expect(rightModifierRule).toMatch(/align-items:\s*flex-end/);
    expect(rightModifierRule).toMatch(/text-align:\s*right/);
  });

  it('the right card\'s eyebrow dot mirrors to the trailing (right) side — minor finding from WorldClass review (Vibes)', () => {
    // The shared .ocms-feature-eyebrow class (feature-sections.ts) always
    // paints its decorative dot on the LEFT with a fixed margin-right —
    // correct by default for the left card, wrong for the right card's
    // own right-justified text. Only the right card gets an override.
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    expect(section.css).toMatch(/\.ocms-photo-split__card-content--right \.ocms-feature-eyebrow\s*\{[^}]*flex-direction:\s*row-reverse/);
    expect(section.css).toMatch(/\.ocms-photo-split__card-content--right \.ocms-feature-eyebrow::before\s*\{[^}]*margin-left:\s*1\.2rem/);
    // Left card gets no such override — the shared class's own default
    // (dot-then-text) is already correct there.
    expect(section.css).not.toMatch(/\.ocms-photo-split__card-content--left \.ocms-feature-eyebrow\s*\{[^}]*flex-direction/);
  });

  it('card-content has its OWN explicit width:50% + left:0/right:0 — mirrors .photo\'s own static base position exactly, since it\'s no longer nested inside it to inherit sizing/position for free', () => {
    // WorldClass review (Architecture, sev7): now that card-content is a
    // sibling of .photo, not a descendant, inset:0 (relative to a 50%
    // parent) no longer applies — it needs its own explicit geometry
    // that happens to match .photo's own base position exactly, so its
    // independently-applied identical animation (see css.test.ts) lands
    // it at the same visual spot as its own photo at every frame.
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    const baseRule = section.css.match(/\.ocms-photo-split__card-content\s*\{([^}]*)\}/)![1];
    expect(baseRule).toMatch(new RegExp(`width:\\s*${PHOTO_SPLIT_PANEL_WIDTH_PERCENT}%`));
    expect(baseRule).toMatch(/position:\s*absolute/);
    expect(baseRule).toMatch(/height:\s*100%/);
    const leftModifierRule = section.css.match(/\.ocms-photo-split__card-content--left\s*\{([^}]*)\}/)![1];
    expect(leftModifierRule).toMatch(/left:\s*0/);
    const rightModifierRule = section.css.match(/\.ocms-photo-split__card-content--right\s*\{([^}]*)\}/)![1];
    expect(rightModifierRule).toMatch(/right:\s*0/);
  });

  it('no leftover CSS `order` property anywhere — the prior DOM-reorder mechanism this section briefly used is entirely obsolete now that each card is a genuine, naturally-ordered sibling of its own photo', () => {
    const section = getSection('photo-split-reveal');
    if (!section) throw new Error('photo-split-reveal not registered');
    expect(section.css).not.toMatch(/\border:\s*-?\d/);
  });
});
