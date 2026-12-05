// ===========================================
// CMS TEMPLATES — CUSTOM SECTIONS
// ===========================================
// Original sections designed for the first site that don't map
// directly to the reference design patterns. These are NOT in feature-sections.ts
// and are excluded from the reference completion gate.
// ===========================================

import type { SectionContext } from '../types';
import { sanitizeBodyHtml } from '../sanitize-body-html';
import { registerSection, themedCss } from './types';
import { escapeHtml, sanitizeCssUrl, safeHref, idSafe } from '../image-utils';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';
import { renderInquiryForm, inquiryFormCSS } from './inquiry-form';
import { PHOTO_SPLIT_CHOREOGRAPHY, PHOTO_SPLIT_PANEL_WIDTH_PERCENT } from './photo-split-reveal/choreography';
import { generatePhotoSplitCSS } from './photo-split-reveal/css';
import { SCATTER_REVEAL_CHOREOGRAPHY, SCATTER_REVEAL_STAGE_MARGIN_PX, SCATTER_REVEAL_SECTION_HEIGHT_VH } from './scatter-reveal/choreography';
import { generateScatterCSS } from './scatter-reveal/css';

// ----- CSS -----

const customSectionsCSS = `
/* ============================================
   About Story — text + portrait duo
   ============================================
   Light section (cream bg), dark text. Left column: eyebrow
   + prose body (8 of 24 grid cols = 444px). Right: two portrait
   images side by side (8 cols each).

   Both image containers physically translate as the section scrolls:
   left sinks (0 → 180px), right rises (0 → −60px). overflow:clip on
   the section contains movement. Padding 135px top/bottom. */
.ocms-about-story {
  padding: 135px 0;
  background: rgb(243,240,236);
  color: rgb(33,35,37);
  overflow: clip;
}
.ocms-about-story__inner {
  margin: 0 36px;
  display: grid;
  grid-template-columns: repeat(24, 1fr);
  column-gap: 18px;
  align-items: center;
}
.ocms-about-story__text {
  grid-column: 1 / 9;
  padding-right: 72px;
}
.ocms-about-story__eyebrow {
  margin-bottom: 27px;
  color: color-mix(in srgb, rgb(33,35,37) 60%, transparent);
}
.ocms-about-story__eyebrow::before { display: none; }
.ocms-about-story__body {
  font-size: 14.4px;
  font-weight: 400;
  line-height: 1.56;
  color: color-mix(in srgb, rgb(33,35,37) 80%, transparent);
}
.ocms-about-story__body p { margin: 0 0 18px 0; }
.ocms-about-story__body p:last-child { margin-bottom: 0; }
/* A mid-body heading (e.g. between two paragraphs, to emphasize a point) —
   full color (not the muted body tone), with real breathing room on both
   sides so it reads as a break, not just another line. font-weight: 400
   (not bold) — matches the hero title's own weight and blends into the
   page's type system instead of shouting. */
.ocms-about-story__body h3 {
  font-size: 17px;
  font-weight: 400;
  line-height: 1.3;
  color: rgb(33,35,37);
  margin: 27px 0 18px 0;
}
.ocms-about-story__images {
  grid-column: 9 / 25;
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 18px;
  align-items: start;
}
/* One-image mode, centered — see renderAboutStory's own comment on
   isOneImage for the full column-math rationale. Shifts the same
   16-column-wide text+image pair 4 columns to the right of its default
   (un-centered) position, so it sits centered in the 24-column grid with
   an equal 4-column margin on both sides instead of the default's dead
   space trailing only on the right. */
.ocms-about-story--one-image .ocms-about-story__text { grid-column: 5 / 13; }
.ocms-about-story--one-image .ocms-about-story__images {
  grid-column: 13 / 21;
  /* REAL BUG, found live 2026-10-01: .images keeps its own internal
     1fr/1fr sub-grid regardless of this outer grid-column change — the
     sole image still only auto-places into the FIRST of those two
     sub-tracks, leaving the second sub-track (half of THIS now-narrower
     8-column span) empty too. Live-measured: left margin 267px vs right
     margin 498px, not the equal split the grid-column math alone
     promised. A single explicit 1fr track (not two) makes the lone image
     actually fill its full 8-column span, which is what the centering
     math above assumes. */
  grid-template-columns: 1fr;
}
/* flip (2026-10-01, Max: "duplicate this section, and then flip it
   horizontally") — image on the left, text on the right. Swaps the SAME
   two grid-column spans one-image mode already uses (5/13 and 13/21),
   and moves .text's gap-creating padding from its right side to its
   left side — the image is now adjacent on .text's LEFT, so that's
   where the extra 72px (on top of .inner's own 18px column-gap, same
   real 90px total "standard margin" this component already uses) needs
   to live. Requires --one-image too (see the flip variable's own
   comment in renderAboutStory) — this selector intentionally never
   matches on its own.

   grid-auto-flow: dense is REQUIRED here — a REAL bug, found live
   2026-10-01 (Max: "picture and text aren't even" — the image was
   rendering ~760px below the text, not just unaligned by a few pixels).
   .text is still DOM-FIRST (flip only swaps grid-column values, never
   reorders the DOM) — with the default sparse auto-placement, the
   browser places DOM-first .text at columns 13/21 in row 1, advances its
   placement cursor forward to column 21, then tries to place DOM-second
   .images at columns 5/13 — which is BEHIND that cursor, so sparse
   packing pushes it into a brand new row 2 entirely instead of
   backfilling the empty 5/13 columns still open in row 1. dense packing
   makes the algorithm backfill that exact gap instead of creating a new
   row. Confirmed live via direct measurement before and after: .text top
   2303px / .images top 3062.7px (759px apart, two different rows) with
   sparse (the default); a single shared row with dense. Scoped to
   --flipped only, not .inner's own base rule — every OTHER mode (split,
   one-image unflipped) already has its items in ascending column order
   matching DOM order, so sparse vs dense is a genuine no-op there; this
   is the one case where DOM order and visual column order actually
   diverge. */
.ocms-about-story--one-image.ocms-about-story--flipped .ocms-about-story__inner {
  grid-auto-flow: dense;
}
.ocms-about-story--one-image.ocms-about-story--flipped .ocms-about-story__images {
  grid-column: 5 / 13;
}
.ocms-about-story--one-image.ocms-about-story--flipped .ocms-about-story__text {
  grid-column: 13 / 21;
  padding-right: 0;
  padding-left: 72px;
}
.ocms-about-story__img {
  aspect-ratio: 3 / 4;
}
.ocms-about-story__img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
/* Left drops fast (180px), right rises slow (60px) — 3:1 ratio means they
   diverge throughout the scroll and are 120px apart at mid-section. */
@keyframes ocms-as-parallax-down {
  from { transform: translateY(0);     }
  to   { transform: translateY(180px); }
}
@keyframes ocms-as-parallax-up {
  from { transform: translateY(0);     }
  to   { transform: translateY(-60px); }
}
.ocms-about-story__img:first-child {
  animation: ocms-as-parallax-down linear both;
  animation-timeline: view();
  animation-range: cover 0% cover 100%;
}
.ocms-about-story__img:last-child {
  animation: ocms-as-parallax-up linear both;
  animation-timeline: view();
  animation-range: cover 0% cover 100%;
}
@supports not (animation-timeline: view()) {
  .ocms-about-story__img:first-child,
  .ocms-about-story__img:last-child { animation: none; transform: none; }
}
@media (max-width: 900px) {
  .ocms-about-story__inner {
    display: flex;
    flex-direction: column;
    gap: 54px;
    margin: 0 20px;
  }
  .ocms-about-story__text { padding-right: 0; padding-left: 0; }
  .ocms-about-story__img:first-child,
  .ocms-about-story__img:last-child { animation: none; transform: none; }
}
@media (max-width: 600px) {
  .ocms-about-story { padding: 80px 0; }
}

/* 'centered' layout — a single statement column, no eyebrow, no portrait
   images, equal margins on both sides (max-width + auto margins, not a
   grid column). Same body typography/color as the split layout above, so
   it reads as the same family of section, just a different shape.
   "Centered" describes the COLUMN'S position on the page (equal left/right
   margins) — the text itself is left-justified, not center-aligned, per
   Max's explicit follow-up corrections (first right, then left). */
.ocms-about-story__centered {
  max-width: 760px;
  margin: 0 auto;
  padding: 0 36px;
  text-align: left;
}
.ocms-about-story--centered .ocms-about-story__body {
  font-size: 20px;
  line-height: 1.5;
}
.ocms-about-story--centered .ocms-about-story__body h3 {
  /* Same font family as the hero's own title (image-header's h1 —
     var(--font-heading,...), the site's configured heading typeface) —
     the body text around it inherits var(--font-body,...) instead, which
     happens to resolve to the same family for this org today but is a
     different variable, and the two are free to diverge in the future. */
  font-family: var(--font-heading, system-ui, sans-serif);
  font-size: 40px;
  text-align: center;
  margin-top: 36px;
  margin-bottom: 24px;
  /* Breakout width, scaled to the viewport rather than a fixed px
     overhang (Max: "go even wider... should be based on vw somehow w/ a
     max width") — capped so it never gets absurd on very wide monitors.
     width:50vw-anchored margin-left + translateX(-50%) centers the box on
     its own containing block's center line regardless of the box's own
     width, which is what actually lets a vw-based width break out of the
     parent's narrower, fixed max-width column without any px arithmetic
     tied to that column's own size. */
  width: 90vw;
  max-width: 1100px;
  margin-left: 50%;
  transform: translateX(-50%);
}
@media (max-width: 600px) {
  .ocms-about-story__centered { padding: 0 20px; }
  .ocms-about-story--centered .ocms-about-story__body { font-size: 16px; }
  /* Slightly narrower vw on mobile (still wider than the 94%-viewport-wide
     column itself at this breakpoint, just with a bit of breathing room on
     each side) — margin-left:50%/transform centering above still applies,
     only width/font-size/vertical-margins change here. */
  .ocms-about-story--centered .ocms-about-story__body h3 { font-size: 28px; width: 94vw; margin-top: 27px; margin-bottom: 18px; }
}

/* ============================================
   Project Showcase — studiod.nu sticky-cover-reveal
   ============================================
   Full-bleed stacked project cards. Each 900px tall with a cover photo
   that slides DOWN 450px (half card height) as the card scrolls through
   the viewport — the card's white background peeks in from the top as
   each cover retreats, creating a peel/reveal between cards.

   overflow:clip on the card contains the cover's downward travel without
   creating a scroll container (overflow:hidden would break view()). EVERY
   card's cover is animated, the last one included, so the white band shows
   between every two cards (Max, 2026-11-29). The reference site kept its
   last card still; until 1.0.2 this section did too.

   Source: studiod.nu/en .featured-projects. Recon 2026-06-06.
   Measurements from the reference capture of the projects section. */
.ocms-project-showcase {
  background: rgb(255,255,255);
}
.ocms-project-showcase__list {
  display: flex;
  flex-direction: column;
}
.ocms-project-showcase__item {
  height: 900px;
  position: relative;
  overflow: clip;
  background: rgb(255,255,255);
  display: block;
  text-decoration: none;
  color: inherit;
}
.ocms-project-showcase__cover {
  position: absolute;
  inset: 0;
  overflow: clip;
}
.ocms-project-showcase__cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
/* Cover slides DOWN as card scrolls through viewport — reveals white bg from top.
   overflow:clip on .item clips the travel without creating a scroll container
   (overflow:hidden would break animation-timeline: view() on the cover child).
   cover 0% = card enters viewport; cover 100% = card exits — exactly 900px window. */
@keyframes ocms-ps-cover-exit {
  from { transform: translateY(0); }
  to   { transform: translateY(450px); }
}
.ocms-project-showcase__item .ocms-project-showcase__cover {
  animation: ocms-ps-cover-exit linear both;
  animation-timeline: view();
  animation-range: cover 0% cover 100%;
}
@supports not (animation-timeline: view()) {
  .ocms-project-showcase__item .ocms-project-showcase__cover {
    animation: none;
    transform: none;
  }
}
/* Safety contrast gradient — studiod selects dark photos; CMS images vary */
.ocms-project-showcase__gradient {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(0,0,0,0.4) 0%, transparent 55%);
  pointer-events: none;
}
/* Text overlay: lower-left of card. top:477px in 900px card (53% from top). */
.ocms-project-showcase__info {
  position: absolute;
  top: 477px;
  left: 118px;
  width: 600px;
}
.ocms-project-showcase__category {
  display: block;
  font-size: 16px;
  font-weight: 400;
  line-height: 24px;
  color: rgb(255,255,255);
  margin-bottom: 8px;
}
.ocms-project-showcase__title {
  font-size: 96px;
  font-weight: 300;
  line-height: 96px;
  letter-spacing: -3px;
  /* explicit color beats BASE_CSS h2 { color: var(--color-text) } (type < class specificity) */
  color: rgb(255,255,255);
  margin: 0;
}
/* Portrait thumbnail on right side of card (optional) */
.ocms-project-showcase__thumbnail {
  position: absolute;
  top: 334px;
  left: 817px;
  width: 418px;
  height: 433px;
  overflow: clip;
}
.ocms-project-showcase__thumbnail img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
@media (max-width: 1200px) {
  .ocms-project-showcase__thumbnail { display: none; }
  .ocms-project-showcase__info { width: calc(100% - 80px); }
}
@media (max-width: 900px) {
  .ocms-project-showcase__item {
    height: auto;
    aspect-ratio: 4 / 3;
  }
  .ocms-project-showcase__item .ocms-project-showcase__cover {
    animation: none;
    transform: none;
  }
  .ocms-project-showcase__info {
    top: auto;
    bottom: 40px;
    left: 24px;
    width: calc(100% - 48px);
  }
  .ocms-project-showcase__title {
    font-size: 48px;
    line-height: 52px;
    letter-spacing: -1.5px;
  }
}
@media (max-width: 600px) {
  .ocms-project-showcase__info {
    bottom: 28px;
    left: 20px;
    width: calc(100% - 40px);
  }
  .ocms-project-showcase__title {
    font-size: 36px;
    line-height: 40px;
    letter-spacing: -1px;
  }
  .ocms-project-showcase__category { font-size: 13px; }
}
`;

// ----- Renderer -----

function renderAboutStory(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const body = sanitizeBodyHtml(String(d.body ?? d.content ?? ''));
  // Reads ctx.props directly, never `d` (= ctx.data ?? ctx.props) —
  // `animation` is a LOOK property (docs/CMS_VARIATIONS_DESIGN.md) that must
  // never be overridable by a dynamic ctx.data source. See
  // resolveAnimationClass's own doc comment for the full rationale (Task #102).
  const animationClass = resolveAnimationClass(ctx.props);

  // 'centered' — added for the spoke-page spoke page's standalone
  // statement section (Max: "similar to the second section [founder-bio]...
  // only get rid of the title/eyebrow... text directly in the center of the
  // page with equal margins on both sides"). No eyebrow, no portrait
  // images, no asymmetric grid — just the body copy in a centered column.
  // Default ('split', or left unset) is BYTE-IDENTICAL to this section's
  // original behavior — every existing caller (e.g. /custom's and this
  // spoke page's own founder-bio section) is unaffected.
  if (String(d.layout ?? 'split') === 'centered') {
    return `<section class="ocms-about-story ocms-about-story--centered ocms-feature">
  <div class="ocms-about-story__centered${animationClass}">
    <div class="ocms-about-story__body">${body}</div>
  </div>
</section>`;
  }

  const eyebrow = String(d.eyebrow ?? '');
  const image1Url = String(d.image1Url ?? '');
  const image1AssetId = String(d.image1AssetId ?? '');
  const image2Url = String(d.image2Url ?? '');
  const image2AssetId = String(d.image2AssetId ?? '');
  const src1 = image1Url || (image1AssetId ? ctx.resolveAsset(image1AssetId) : '');
  const src2 = image2Url || (image2AssetId ? ctx.resolveAsset(image2AssetId) : '');
  const alt1 = String(d.image1Alt ?? '');
  const alt2 = String(d.image2Alt ?? '');

  // One-image mode (2026-10-01, Max: "remove the middle picture and move
  // the left and right sections together, with our standard margin").
  // The split layout's own .images box is a 2-col sub-grid (1fr 1fr)
  // holding image1 then image2 — previously BOTH .img wrapper divs always
  // rendered with an empty <img> inside whenever a src was missing, which
  // left a blank box sitting in its own grid track (dead space, not a
  // closed gap). This renderer now builds each wrapper div conditionally
  // — not just its inner <img> — so a caller passing only ONE of
  // image1Url/image1AssetId or image2Url/image2AssetId gets a REAL
  // single-image layout for free: with only one child in the 1fr/1fr
  // grid, standard CSS Grid auto-placement puts it in the FIRST track
  // (same track image1 used to occupy), immediately adjacent to .text at
  // this component's existing, unchanged text/images gap (.text's own
  // padding-right: 72px + .inner's own column-gap: 18px = 90px — this
  // component's real, already-measured "standard margin", not a new
  // value introduced here) — nothing else about the component's CSS
  // needed to change for this. Both-images and zero-images callers are
  // byte-identical to before (two wrapper divs when both src1/src2 are
  // present; the zero-image case — layout:'split' with neither image
  // prop set — now renders zero .img divs instead of two empty ones,
  // which no existing test or caller asserts on).
  const img1Html = src1 ? `<div class="ocms-about-story__img"><img src="${escapeHtml(src1)}" alt="${escapeHtml(alt1)}" loading="lazy" /></div>` : '';
  const img2Html = src2 ? `<div class="ocms-about-story__img"><img src="${escapeHtml(src2)}" alt="${escapeHtml(alt2)}" loading="lazy" /></div>` : '';

  // One-image mode, centered (2026-10-01, Max: "Let's center justify
  // these elements now (equal margin on right & left margins)") — exactly
  // one of src1/src2 present (XOR, not just "not both"): the two-image
  // default already spans the section edge-to-edge by design, so this
  // modifier only ever applies to the new one-image mode above, never
  // changing any existing two-image caller. .text (1/9) and .images
  // (9/25) together span 16 of the 24 grid columns when only one image
  // renders (8 for text + 8 for the single image, since .images' own
  // 1fr/1fr sub-grid gives the sole image half of its 16-column span) —
  // shifting both to 5/13 and 13/21 keeps that same real 16-column pair
  // width but centers it, leaving an equal 4-column margin on both sides
  // instead of the un-centered original's 4-columns-worth of dead space
  // trailing on the right alone. Grid-column-based (not a fixed-px
  // max-width/margin:auto trick) so it stays correct at every viewport
  // width, not just whatever width it was eyeballed at.
  const isOneImage = Boolean(src1) !== Boolean(src2);
  // flip (2026-10-01, Max: "duplicate this section, and then flip it
  // horizontally") — swaps .text and .images to the OPPOSITE side of the
  // one-image centered pair (image on the left, text on the right)
  // without touching DOM order: both elements' grid-column values swap
  // via this modifier, and the 72px gap-creating padding moves from
  // .text's right side to its left side (same real 90px gap, now sitting
  // on the other side of .text, since the image is the one now adjacent
  // on its left instead of its right). Only ever meaningful combined
  // with --one-image (the CSS selector below requires both classes) —
  // flip:true with two images or zero images is a harmless no-op, not an
  // error, matching this package's own established tolerant-prop
  // convention elsewhere (e.g. dividers/stickyReveal on other sections).
  const flip = isOneImage && ctx.props.flip === true;
  const sectionClass = [
    'ocms-about-story',
    isOneImage ? 'ocms-about-story--one-image' : '',
    flip ? 'ocms-about-story--flipped' : '',
    'ocms-feature',
  ].filter(Boolean).join(' ');

  return `<section class="${sectionClass}">
  <div class="ocms-about-story__inner${animationClass}">
    <div class="ocms-about-story__text">
      ${eyebrow ? `<div class="ocms-feature-eyebrow ocms-about-story__eyebrow">${escapeHtml(eyebrow)}</div>` : ''}
      <div class="ocms-about-story__body">${body}</div>
    </div>
    <div class="ocms-about-story__images">
      ${img1Html}${img2Html}
    </div>
  </div>
</section>`;
}

// ----- Registration -----

registerSection(
  {
    id: 'about-story',
    name: 'About Story (text + portrait duo)',
    description: 'Cream section, dark text: narrow text column left (eyebrow + prose) + two portrait images right side by side. Left image has scroll parallax. Adapted from an about-page text and images layout layout. layout:"centered" drops the eyebrow/images entirely for a single centered statement column instead. Providing only ONE of image1/image2 switches to a centered single-image layout (text + one photo, equal margins); flip:true (one-image mode only) mirrors it — image on the left, text on the right.',
    category: 'content',
    expectedDataSource: 'static',
    requiredProps: ['body'],
    optionalProps: ['eyebrow', 'image1Url', 'image1AssetId', 'image2Url', 'image2AssetId', 'image1Alt', 'image2Alt', 'layout', 'flip', 'animation'],
  },
  renderAboutStory,
  customSectionsCSS,
);

// ----- Project Showcase renderer -----

function renderProjectShowcase(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const items = (Array.isArray(d.items) ? d.items : []) as Array<Record<string, unknown>>;
  if (items.length === 0) return '';
  // ctx.props directly, never `d` — `animation` is a LOOK property, never
  // overridable by ctx.data (see resolveAnimationClass's doc comment).
  const animationClass = resolveAnimationClass(ctx.props);

  const cardsHtml = items.map((item) => {
    const title        = String(item.title            ?? '');
    const category     = String(item.category         ?? '');
    const imageUrl     = String(item.imageUrl          ?? '');
    const imageAssetId = String(item.imageAssetId      ?? '');
    const imageAlt     = String(item.imageAlt          ?? title);
    const thumbUrl     = String(item.thumbnailUrl      ?? '');
    const thumbAssetId = String(item.thumbnailAssetId  ?? '');
    const thumbAlt     = String(item.thumbnailAlt      ?? title);
    const href         = String(item.href              ?? '');

    const src   = imageUrl || (imageAssetId ? ctx.resolveAsset(imageAssetId) : '');
    const thumb = thumbUrl || (thumbAssetId ? ctx.resolveAsset(thumbAssetId) : '');

    const tag   = href ? 'a' : 'div';
    const attrs = href ? ` href="${escapeHtml(safeHref(href))}"` : '';

    return `<${tag} class="ocms-project-showcase__item"${attrs}>
      <div class="ocms-project-showcase__cover">
        ${src ? `<img class="ocms-project-showcase__cover-img" src="${escapeHtml(src)}" alt="${escapeHtml(imageAlt)}" loading="lazy">` : ''}
      </div>
      <div class="ocms-project-showcase__gradient"></div>
      <div class="ocms-project-showcase__info">
        ${category ? `<span class="ocms-project-showcase__category">${escapeHtml(category)}</span>` : ''}
        ${title    ? `<h2   class="ocms-project-showcase__title">${escapeHtml(title)}</h2>` : ''}
      </div>
      ${thumb ? `<div class="ocms-project-showcase__thumbnail"><img src="${escapeHtml(thumb)}" alt="${escapeHtml(thumbAlt)}" loading="lazy"></div>` : ''}
    </${tag}>`;
  }).join('\n    ');

  return `<section class="ocms-project-showcase ocms-feature">
  <div class="ocms-project-showcase__list${animationClass}">
    ${cardsHtml}
  </div>
</section>`;
}

registerSection(
  {
    id: 'project-showcase',
    name: 'Project Showcase (studiod.nu)',
    description: 'Vertically stacked full-bleed project cards with cover-slide reveal. Each card 900px tall: cover photo slides down on scroll, revealing white bg below. Category label + 96px/300 title lower-left. Optional portrait thumbnail right side. Every card slides, the last one included, so a white band shows between every two cards.',
    category: 'content',
    expectedDataSource: 'static',
    requiredProps: ['items'],
    optionalProps: ['animation'],
  },
  renderProjectShowcase,
  customSectionsCSS,
);

// ============================================
// Horizontal Process Track
// ============================================
// Dark sticky section: N cards pan horizontally as you scroll, preceded
// by a blank intro card the same width as the first card (so the pan
// into card 1 holds a constant width rather than visibly growing).
// Every card is the same self-contained mechanism: a right-anchored
// background image clipped within its own box, a scrim fading the
// image's left edge into the card's own dark background, and a text
// panel anchored bottom-left. Nothing bleeds past a card's own edge —
// cards are full-viewport width, so the next one is never visible until
// the ordinary pan brings it fully into view (no peek).
//
// The scrim is a SIBLING of the image container (not nested inside it)
// with matching right/width geometry, widened by 3px past its own
// calculated width. This was a real, hard-found bug: a percentage-based
// width resolves to a fractional device pixel (e.g. 531.6px), and the
// browser's rounding of that boundary can leave an exact 1px gap where
// the raw image shows through — worse during active scroll, since the
// row's pan transform recalculates the fractional edge every frame. The
// 3px overlap guarantees the scrim always covers past that rounding
// boundary with margin, and being a later sibling (not a child clipped
// by the image container's own overflow) means nothing can paint over it.
//
// startPct/endPct bracket the section's own view-timeline to the point
// where cover% is actually reachable — this section is used as a page's
// hero (the very first thing on the page), so cover 0% (unscrolled
// entry from below) sits at a negative, unreachable scrollY. Starting
// the pan keyframe at translateX(-INTRO_VW vw) instead of translateX(0)
// means the intro is already scrolled fully out of view by the time
// scrollY reaches 0, so load shows card 1 flush at the left edge instead
// of the intro and card 1 both fully visible at once.
const horizontalProcessTrackCSS = `
.ocms-hpt__sticky {
  position: sticky;
  top: 0;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: rgb(33, 35, 37);
}
.ocms-hpt__scroll {
  display: flex;
  height: 100%;
  will-change: transform;
}
/* Blank intro card — 50vw of pure dark that slides in before the content cards */
.ocms-hpt__intro {
  flex-shrink: 0;
  width: 50vw;
  height: 100%;
  background: rgb(33, 35, 37);
}
.ocms-hpt__card {
  flex-shrink: 0;
  width: 100vw;
  height: 100%;
  position: relative;
  overflow: clip;
  /* Card background is the dark charcoal — image is a right-side accent, not a full bleed */
  background: rgb(33, 35, 37);
}
/* Image: right 62% of card. Left 38% is pure dark. */
.ocms-hpt__bg {
  position: absolute;
  top: 0;
  right: 0;
  width: 62%;
  height: 100%;
  overflow: clip;
}
.ocms-hpt__bg img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  will-change: transform;
}
/* Scrim fades the image's left edge into the card's dark background. See
   the note above horizontalProcessTrackCSS for why this is a sibling of
   .ocms-hpt__bg (matching its geometry + 3px) rather than a child. */
.ocms-hpt__scrim {
  position: absolute;
  top: 0;
  right: 0;
  width: calc(62% + 3px);
  height: 100%;
  background: linear-gradient(to right, rgb(33,35,37) 0%, rgba(33,35,37,0.4) 22%, transparent 48%);
  pointer-events: none;
}
/* Card 1's image takes up more of its own box than the standard 62% (still
   self-contained, no bleed past its own edge) — capped at 65% because its
   panel uses the same fixed left:72px / min(480px, 42vw) geometry as every
   other card's panel, which runs out to 552px at a 2000px viewport. */
.ocms-hpt__card--first .ocms-hpt__bg {
  width: 65%;
}
.ocms-hpt__card--first .ocms-hpt__scrim {
  width: calc(65% + 3px);
}
/* Panel: anchored to bottom-left — large blank dark area at top is the design */
.ocms-hpt__panel {
  position: absolute;
  left: 72px;
  bottom: 120px;
  width: min(480px, 42vw);
  z-index: 1;
}
.ocms-hpt__eyebrow {
  display: block;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(243, 240, 236, 0.5);
  margin-bottom: 20px;
}
.ocms-hpt__heading {
  font-size: clamp(36px, 4vw, 58px);
  font-weight: 300;
  line-height: 1.04;
  letter-spacing: -1.5px;
  color: rgb(243, 240, 236);
  margin: 0 0 24px 0;
}
.ocms-hpt__body {
  font-size: 15px;
  line-height: 1.65;
  color: rgba(243, 240, 236, 0.62);
}
.ocms-hpt__body p { margin: 0 0 14px 0; }
.ocms-hpt__body p:last-child { margin-bottom: 0; }
@supports not (animation-timeline: view()) {
  .ocms-hpt__sticky { position: relative; height: auto; overflow: visible; }
  .ocms-hpt__scroll { flex-direction: column; width: 100% !important; will-change: auto; }
  .ocms-hpt__intro  { display: none; }
  .ocms-hpt__card   { width: 100%; height: 100vh; }
  .ocms-hpt__bg img { will-change: auto; transform: none !important; }
}
@media (max-width: 1100px) {
  .ocms-hpt__bg { width: 58%; }
  .ocms-hpt__scrim { width: calc(58% + 3px); }
  .ocms-hpt__panel { width: min(440px, 38vw); }
}
@media (max-width: 900px) {
  .ocms-hpt__bg { width: 65%; }
  .ocms-hpt__scrim { width: calc(65% + 3px); }
  .ocms-hpt__panel { width: calc(100% - 96px); bottom: 80px; }
  .ocms-hpt__heading { font-size: 36px; letter-spacing: -1px; }
}
@media (max-width: 600px) {
  .ocms-hpt__bg { width: 80%; }
  .ocms-hpt__scrim { width: calc(80% + 3px); }
  .ocms-hpt__panel { left: 24px; bottom: 60px; width: calc(100% - 48px); }
  .ocms-hpt__heading { font-size: 30px; letter-spacing: -0.6px; }
}
/* Keyframe names stay static (shared across every instance of this
   section on a page) — only the animation-range and these two CSS
   custom properties vary per instance, set inline on #{id}-track. This
   matches the convention used elsewhere in this file (showroom-banner,
   duo-images): a per-instance ID-suffixed keyframe NAME can't be
   statically verified as "used" by the automation.test.ts orphan-keyframe
   check, since its regex can't see through a template-literal
   interpolation glued directly onto the name. --hpt-total-pan varies
   with item count (more cards = more distance to pan); --hpt-counter-pan
   is always 15% of that. INTRO_VW (50vw) is hardcoded here since it's
   the same for every instance. */
@keyframes hpt-pan {
  from { transform: translateX(-50vw); }
  to   { transform: translateX(calc(-1 * var(--hpt-total-pan))); }
}
@keyframes hpt-bg {
  from { transform: translateX(0) scale(1.3); }
  to   { transform: translateX(var(--hpt-counter-pan)) scale(1.3); }
}
@keyframes hpt-exit {
  from { transform: translateY(0); }
  to   { transform: translateY(-100vh); }
}
`;

interface HorizontalProcessItem {
  eyebrow?: string;
  heading?: string;
  body?: string;
  coverUrl?: string;
  coverAssetId?: string;
  coverAlt?: string;
}

function renderHorizontalProcessTrack(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const items = (d.items as HorizontalProcessItem[] | undefined) ?? [];
  const total = items.length;
  if (total === 0) return '';
  const id = `hpt-${idSafe(ctx.slotName)}`;
  // ctx.props directly, never `d` — `animation` is a LOOK property, never
  // overridable by ctx.data (see resolveAnimationClass's doc comment). This
  // section has no wrapping <section> tag (its root is the sticky-track div
  // below), so the entrance animation is applied to that root instead.
  const animationClass = resolveAnimationClass(ctx.props);

  const cardsHtml = items.map((item, i) => {
    const src = String(item.coverUrl ?? '') || (item.coverAssetId ? ctx.resolveAsset(String(item.coverAssetId)) : '');
    const alt = String(item.coverAlt ?? '');
    const eyebrow = String(item.eyebrow ?? '');
    const heading = escapeHtml(String(item.heading ?? '')).replace(/\n/g, '<br>');
    const body = sanitizeBodyHtml(String(item.body ?? ''));

    const isFirst = i === 0;
    const firstCardClass = isFirst ? ' ocms-hpt__card--first' : '';

    return `<div class="ocms-hpt__card${firstCardClass}">
    <div id="${id}-bg-${i}" class="ocms-hpt__bg">
      ${src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="${i === 0 ? 'eager' : 'lazy'}">` : ''}
    </div>
    <div class="ocms-hpt__scrim"></div>
    <div class="ocms-hpt__panel">
      ${eyebrow ? `<span class="ocms-hpt__eyebrow">${escapeHtml(eyebrow)}</span>` : ''}
      ${heading ? `<h2 class="ocms-hpt__heading">${heading}</h2>` : ''}
      ${body ? `<div class="ocms-hpt__body">${body}</div>` : ''}
    </div>
  </div>`;
  }).join('\n  ');

  // Every card is the same width (100vw, no peek). NM/startPct/endPct
  // pace the view-timeline across N cards at M=2.1 (210vh each — see the
  // track height below), independent of card width.
  const INTRO_VW = 50;
  const CARD_VW = 100;
  const cardWidthsVw = items.map(() => CARD_VW);
  const combinedVw = INTRO_VW + cardWidthsVw.reduce((sum, w) => sum + w, 0);
  const lastCardVw = cardWidthsVw[cardWidthsVw.length - 1];
  const M = 2.1;
  const NM = total * M;
  const totalPanVw = combinedVw - lastCardVw;
  const counterPanVw = (totalPanVw * 0.15).toFixed(1);
  const bgSelectors = items.map((_, i) => `#${id}-bg-${i} img`).join(',');
  const startPct = Math.round(100 / (NM + 1));
  const endPct   = Math.round(100 * NM / (NM + 1));

  const instanceCSS = [
    `#${id}-track{view-timeline-name:--hpt-${id};view-timeline-axis:block;--hpt-total-pan:${totalPanVw}vw;--hpt-counter-pan:${counterPanVw}vw;}`,
    `#${id}-scroll{animation:hpt-pan linear both;animation-timeline:--hpt-${id};animation-range:cover ${startPct}% cover ${endPct}%;}`,
    bgSelectors + `{animation:hpt-bg linear both;animation-timeline:--hpt-${id};animation-range:cover ${startPct}% cover ${endPct}%;}`,
    // Slide the sticky panel upward during the tail (after panning stops) so the next section is revealed smoothly.
    `#${id}-sticky{animation:hpt-exit linear both;animation-timeline:--hpt-${id};animation-range:cover ${endPct}% cover 100%;}`,
  ].join('');

  return `<div id="${id}-track" class="${animationClass.trim()}" style="height:calc(${total} * 210vh);position:relative;">
  <style>${instanceCSS}</style>
  <div id="${id}-sticky" class="ocms-hpt__sticky">
    <div id="${id}-scroll" class="ocms-hpt__scroll">
      <div class="ocms-hpt__intro"></div>
      ${cardsHtml}
    </div>
  </div>
</div>`;
}

registerSection(
  {
    id: 'horizontal-process-track',
    name: 'Horizontal Process Track',
    description: 'Dark sticky section: N cards pan horizontally as you scroll. Each card has a full-bleed background image (parallax counter-pan) and a text panel (eyebrow + heading + body).',
    category: 'visual',
    expectedDataSource: 'static',
    requiredProps: ['items'],
    optionalProps: ['animation'],
  },
  renderHorizontalProcessTrack,
  horizontalProcessTrackCSS,
);
const imageRevealCSS = `
/* ============================================
   Clip Expand Hero — exoape-style
   ============================================
   200vh section. Sticky inner pins to viewport.
   Pure CSS via animation-timeline: view().
   Named view-timeline on section so sticky children
   can reference the section's scroll position.
   p=0→1 over entry 0%→75% (JS formula: (h-top)/(h×0.75)).
   Content fades entry 45%→75% (JS: p>0.6 → (p-0.6)/0.4). */
.ocms-image-reveal {
  height: 300vh;
  height: 300svh;
  background: transparent;
  position: relative;
  z-index: 2;
  view-timeline-name: --ocms-ir-tl;
  view-timeline-axis: block;
}
.ocms-image-reveal__pin {
  position: sticky;
  top: 0;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  animation: ocms-ir-slideup linear both;
  animation-timeline: --ocms-ir-tl;
  animation-range: cover 50% cover 74%;
}
/* --ir-x: start inset on each side; mobile overrides to 4% */
.ocms-image-reveal__media {
  --ir-x: 8%;
  position: absolute;
  inset: 0;
  clip-path: polygon(var(--ir-x) 0, calc(100% - var(--ir-x)) 0, calc(100% - var(--ir-x)) 100%, var(--ir-x) 100%);
  will-change: clip-path;
  animation: ocms-ir-expand linear both;
  animation-timeline: --ocms-ir-tl;
  animation-range: entry 50% entry 90%;
}
.ocms-image-reveal__img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  animation: ocms-ir-descale linear both;
  animation-timeline: --ocms-ir-tl;
  animation-range: entry 50% entry 90%;
}
/* Dark overlay fades in as reveal completes */
.ocms-image-reveal__overlay {
  position: absolute;
  inset: 0;
  background: rgba(20,19,18,0.28);
  opacity: 0;
  pointer-events: none;
  animation: ocms-ir-fade-in linear both;
  animation-timeline: --ocms-ir-tl;
  animation-range: entry 50% entry 90%;
}
.ocms-image-reveal__content {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 0 8%;
  color: rgb(252,246,244);
  opacity: 0;
  animation: ocms-ir-fade-in linear both;
  animation-timeline: --ocms-ir-tl;
  animation-range: entry 50% entry 90%;
}
.ocms-image-reveal__eyebrow {
  font-size: 11px;
  font-weight: 400;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgba(252,246,244,0.6);
  margin-bottom: 20px;
}
.ocms-image-reveal__title {
  font-size: clamp(32px, 5.556vw, 80px);
  font-weight: 300;
  letter-spacing: -0.03em;
  line-height: 1.0;
  color: rgb(252,246,244);
  margin: 0;
}
@keyframes ocms-ir-expand {
  from { clip-path: polygon(var(--ir-x) 0, calc(100% - var(--ir-x)) 0, calc(100% - var(--ir-x)) 100%, var(--ir-x) 100%); }
  to   { clip-path: polygon(0% 0, 100% 0, 100% 100%, 0% 100%); }
}
@keyframes ocms-ir-descale {
  from { transform: scale(1.08); }
  to   { transform: scale(1.0); }
}
@keyframes ocms-ir-fade-in {
  from { opacity: 0; }
  to   { opacity: 1; }
}
@keyframes ocms-ir-slideup {
  from { transform: translateY(0); }
  to   { transform: translateY(-100vh); }
}
@media (max-width: 600px) {
  .ocms-image-reveal__media { --ir-x: 4%; }
  .ocms-image-reveal__title { font-size: clamp(28px, 9vw, 48px); }
}
/* Graceful degradation: fully-revealed static state for browsers without view-timeline */
@supports not (animation-timeline: view()) {
  .ocms-image-reveal__pin { animation: none; transform: none; }
  .ocms-image-reveal__media { clip-path: none; animation: none; }
  .ocms-image-reveal__img { transform: none; animation: none; }
  .ocms-image-reveal__overlay { opacity: 0.28; animation: none; }
  .ocms-image-reveal__content { opacity: 1; animation: none; }
}
`;

function renderImageReveal(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const heading = String(d.heading ?? '');
  const imageUrl = String(d.imageUrl ?? '');
  const imageAssetId = String(d.imageAssetId ?? '');
  const imageAlt = String(d.imageAlt ?? '');
  const src = imageUrl || (imageAssetId ? ctx.resolveAsset(imageAssetId) : '');
  // ctx.props directly, never `d` — `animation` is a LOOK property, never
  // overridable by ctx.data (see resolveAnimationClass's doc comment).
  // Applied to the <section> root itself, not .ocms-image-reveal__pin or any
  // of its children — every one of those already carries its own scroll-
  // driven `animation` (ocms-ir-slideup/-expand/-descale/-fade-in) bound to
  // this section's own named timeline (--ocms-ir-tl); stacking a SECOND
  // `animation:` shorthand from a generic entrance class onto any of them via
  // a separate class selector would not layer — it would flatly override
  // whichever one loses the cascade, silently breaking the existing reveal.
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-image-reveal ocms-feature${animationClass}">
  <div class="ocms-image-reveal__pin">
    <div class="ocms-image-reveal__media">
      ${src ? `<img class="ocms-image-reveal__img" src="${escapeHtml(src)}" alt="${escapeHtml(imageAlt)}" loading="lazy">` : ''}
      <div class="ocms-image-reveal__overlay"></div>
    </div>
    ${(eyebrow || heading) ? `<div class="ocms-image-reveal__content">
      ${eyebrow ? `<span class="ocms-image-reveal__eyebrow">${escapeHtml(eyebrow)}</span>` : ''}
      ${heading ? `<h2 class="ocms-image-reveal__title">${escapeHtml(heading)}</h2>` : ''}
    </div>` : ''}
  </div>
</section>`;
}

registerSection(
  {
    id: 'clip-expand-hero',
    name: 'Clip Expand Hero',
    description: '200vh sticky section — image starts clipped to narrow column and expands to full-width on scroll, scaling from 1.08 to 1.0. Text overlay fades in at 60% reveal.',
    category: 'visual',
    expectedDataSource: 'static',
    requiredProps: ['imageUrl'],
    optionalProps: ['imageAssetId', 'imageAlt', 'eyebrow', 'heading', 'animation'],
  },
  renderImageReveal,
  imageRevealCSS,
);
const parallaxPortraitDuoCSS = `
.ocms-ppd {
  display: grid;
  grid-template-columns: 37fr 35fr 28fr;
  align-items: start;
  padding: 80px 72px;
  gap: 0 32px;
  overflow: visible;
  background: rgb(244, 242, 239);
  margin-top: -150px;
}
.ocms-ppd__text {
  padding-left: 24px;
  margin-top: 130px;
}
.ocms-ppd__cta {
  margin-top: 32px;
}
.ocms-ppd__eyebrow {
  display: inline-block;
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgb(30, 27, 22);
  border: 1px solid rgba(30,27,22,0.3);
  border-radius: 20px;
  padding: 4px 12px;
  margin-bottom: 28px;
}
.ocms-ppd__heading {
  font-size: 48px;
  font-weight: 300;
  line-height: 1.08;
  letter-spacing: -1.2px;
  color: rgb(30, 27, 22);
  margin: 0 0 28px 0;
  white-space: pre-line;
}
.ocms-ppd__body {
  font-size: 16px;
  line-height: 1.7;
  color: rgba(30,27,22,0.72);
}
.ocms-ppd__body p { margin: 0 0 16px 0; }
.ocms-ppd__body p:last-child { margin-bottom: 0; }
.ocms-ppd__img1 {
  height: 720px;
  margin-top: 240px;
  overflow: clip;
  will-change: transform;
  animation: ocms-ppd-slow linear both;
  animation-timeline: view();
  animation-range: cover 0% cover 100%;
}
.ocms-ppd__img1 img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ocms-ppd__img2 {
  height: 640px;
  margin-top: 245px;
  overflow: clip;
  will-change: transform;
  animation: ocms-ppd-fast linear both;
  animation-timeline: view();
  animation-range: cover 0% cover 100%;
}
.ocms-ppd__img2 img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
/* One-image mode, 2026-10-06 — see renderParallaxPortraitDuo's own
   isOneImage comment. With only 2 real DOM children left (whichever one
   image div + .text, always in that order), the default 3-track
   37fr/35fr/28fr grid would leave the third track an empty, unfilled gap.
   37fr is reused as the image track's own width regardless of whether
   img1 or img2 is the one that survives (both are similar-proportion
   portrait photos; img1's own original width is the one neutral "image
   column" value rather than inventing a second, untested one for an
   img2-only caller) — still true of the 4-track grid below.
   COMPOUND SELECTOR, not a bare .ocms-ppd--one-image, found by independent
   WorldClass review 2026-10-06: a single-class selector here has the SAME
   (0,1,0) specificity as the base '.ocms-ppd' rule above and as the
   '@media (max-width: 900px) .ocms-ppd' rule below — a future edit that
   reorders these blocks, or adds another equal-specificity rule after this
   one, would silently defeat it with zero visible error, the exact
   specificity-vs-source-order trap this file's own CLAUDE.md history
   documents recurring more than once. '.ocms-ppd.ocms-ppd--one-image'
   (0,2,0) wins unconditionally regardless of source order. The two child
   selectors below follow the SAME compound-prefix convention for the same
   reason, even though no competing rule touches their grid-column today.

   REVISED 2026-10-07, Max's direct request: the original fix here simply
   collapsed to a 2-column '37fr 28fr' grid, which closed the dead-column
   gap but had a side effect Max caught live — stretched to fill the same
   72px-padded width section 2 uses for THREE columns, the lone image
   rendered visibly larger than either photo in section 2's own two-image
   grid. Max's ask, in order: (1) make the image the same size as section
   2's photos, (2) once that's true, add equal left/right margins so this
   section reads smaller/narrower than section 2, not edge-to-edge.
   Both are the same fix: keep the image's own track at 37fr and the
   text's own track at 28fr — the EXACT same proportions section 2 itself
   uses for image1 and text — and let the 35fr this freed up (previously
   image2's own track, now unused) become two 17.5fr margin tracks
   flanking the content instead of being absorbed into a wider 2-column
   split. 37+28+17.5+17.5 = 100fr, so the fr-to-pixel ratio stays anchored
   to the SAME 100-unit scale section 2's own 3-column grid uses — the
   image and text come out genuinely the same physical size as their
   section-2 counterparts (not just proportionally similar), not a
   separately-invented 2-column ratio. This exact technique — keep each
   visible track's own real width, turn the freed track into symmetric
   margin instead of redistributing it to the remaining content — mirrors
   about-story's own established one-image centering fix (2026-10-01, see
   that component's own isOneImage comment), applied here for the first
   time to this sibling component. Requires explicit grid-column on each
   child (auto-placement would otherwise put the image into the new FIRST
   track, the margin, instead of track 2) — see the child selectors below
   and their own 900px-breakpoint reset (auto-placement is restored there,
   since that breakpoint's own single-track override makes explicit
   column numbers meaningless/harmful). Measured discrepancy, disclosed
   rather than chased to the pixel: this grid now carries 3 interior gaps
   (margin-image, image-text, text-margin) at the shared 32px column-gap
   instead of section 2's 2 gaps — one extra 32px gap spread across the
   content width costs the image track ~0.37 x 32 = ~12px versus a
   gap-neutral comparison, i.e. the one-image photo comes out a few pixels
   NARROWER than section 2's own image1, not wider — the only claim that
   actually matters here, and it holds at any container width since it
   falls straight out of the fr-ratio math, not a fixed-pixel estimate.
   (The exact percentage this represents is width-dependent — a fixed 32px
   gap is a larger share of a narrower container — and was not re-derived
   against this page's real rendered width; the qualitative
   smaller-not-larger direction is what was verified and is what's load-
   bearing.) Visually this reads as "the same size," which is what was
   asked for; a pixel-exact match would require zeroing this rule's own
   gap and re-deriving the margin math around a fixed 32px constant
   instead of a third fr-based track — not worth the added complexity for
   a small, direction-safe difference. */
.ocms-ppd.ocms-ppd--one-image {
  grid-template-columns: 17.5fr 37fr 28fr 17.5fr;
}
.ocms-ppd.ocms-ppd--one-image .ocms-ppd__img1,
.ocms-ppd.ocms-ppd--one-image .ocms-ppd__img2 {
  grid-column: 2;
}
.ocms-ppd.ocms-ppd--one-image .ocms-ppd__text {
  grid-column: 3;
}
/* Zero-image mode, 2026-10-06 round 3 — REAL BUG found by independent
   WorldClass review: this component is also reachable with zero images
   through an already-shipped, LIVE admin path — the 'spoke-article'
   preset template (templates/presets/spoke-article.ts) registers this
   component's slot as required:false with no default props, and the
   real page-creation route (apps/web/src/app/api/cms/views/route.ts)
   creates every template slot with props:undefined — so an admin
   creating a new page from that preset and viewing/publishing it before
   adding content hits this exact path today, not a dormant one. With no
   explicit grid-column override, the sole remaining child (.text)
   auto-places into the first (37fr) track of the unmodified 3-track
   grid, leaving the other 63% of the section width empty — the same
   "dead column" defect this entire one-image mode exists to eliminate,
   just for the other XOR branch. Collapsing to a single full-width
   track here removes the dead space the same way the one-image fix
   does, with .text (the only child) filling the whole row. */
.ocms-ppd.ocms-ppd--no-image {
  grid-template-columns: 1fr;
}
@keyframes ocms-ppd-slow {
  from { transform: translateY(60px); }
  to   { transform: translateY(-60px); }
}
@keyframes ocms-ppd-fast {
  from { transform: translateY(180px); }
  to   { transform: translateY(-180px); }
}
@supports not (animation-timeline: view()) {
  .ocms-ppd__img1,
  .ocms-ppd__img2 { animation: none; transform: none; }
}
@media (max-width: 900px) {
  .ocms-ppd { grid-template-columns: 1fr 1fr; padding: 60px 40px; gap: 40px 24px; }
  .ocms-ppd__text { grid-column: 1 / -1; padding-left: 0; }
  .ocms-ppd__img1 { margin-top: 0; }
  .ocms-ppd__img2 { margin-top: 0; }
  /* REAL BUG, found by independent WorldClass review 2026-10-06 (both
     Architecture and Vibes agents independently found this exact gap):
     this breakpoint's own '.ocms-ppd { grid-template-columns: 1fr 1fr }'
     rule was never scoped for one-image mode. With only 2 real DOM
     children (one image + .text, and .text forced to 'grid-column: 1/-1'
     by the rule above, pushing it to its own full-width row), the single
     image lands alone in column 1 of a 2-column row — column 2 sits
     empty, a visible dead gap beside the photo on any 601-900px viewport.
     This is the exact "dead empty track" defect this whole one-image mode
     exists to eliminate, just unaudited at this specific breakpoint.
     Collapsing to a single track here (matching the 600px breakpoint's
     own single-column treatment below) removes the dead column entirely —
     the lone image fills the full row, .text keeps stacking below it via
     the unchanged rule two lines up. Compound selector for the same
     specificity-safety reason as the desktop rule above. */
  .ocms-ppd.ocms-ppd--one-image { grid-template-columns: 1fr; }
  /* 2026-10-07 — required by the same day's desktop margin fix above: the
     desktop rule explicitly places the image at grid-column:2 and text at
     grid-column:3 (a real 4-track grid there). This breakpoint collapses
     to a SINGLE track (immediately above), so those column numbers no
     longer correspond to anything real — left unreset, the browser would
     auto-generate extra implicit columns to satisfy them, putting image
     and text side by side again instead of stacking, silently reopening
     the exact dead-column/wrong-layout defect this whole mode exists to
     prevent. Compound selector (three classes, specificity (0,3,0)), same
     specificity-safety convention as every other modifier rule in this
     file. For img1/img2, there's no competing grid-column rule anywhere
     in the file to out-rank — belt-and-suspenders consistency only. For
     .text, it genuinely matters: the bare '.ocms-ppd__text { grid-column:
     1 / -1; }' rule two lines up, in this same media block, is
     unconditional (not scoped away from one-image mode) and sets the
     SAME property on the SAME element — specificity (0,1,0), a real
     competing rule this reset has to out-rank. A bare reset selector
     would currently still win against it on source order alone (this
     rule comes later), but that's exactly the fragile reliance on
     ordering this file's own specificity-safety convention exists to
     avoid — the compound (0,3,0) prefix makes it win unconditionally,
     regardless of any future reordering. Resetting to
     column 1 here restores plain single-column stacking; carries through
     to the 600px breakpoint below unmodified, since nothing there
     re-touches grid-column for these children either. */
  .ocms-ppd.ocms-ppd--one-image .ocms-ppd__img1,
  .ocms-ppd.ocms-ppd--one-image .ocms-ppd__img2,
  .ocms-ppd.ocms-ppd--one-image .ocms-ppd__text {
    grid-column: 1;
  }
}
@media (max-width: 600px) {
  .ocms-ppd { grid-template-columns: 1fr; padding: 48px 24px; }
  /* Scoped to NOT one-image mode, 2026-10-06 — the base rule drops img2 on
     phones so the default two-image layout shows exactly one photo + text,
     not zero. In one-image mode, img2 may be the ONE image a caller left
     in (image1 left unset) — hiding it too would leave that caller with
     no photo at all on mobile, a real regression this scope avoids. */
  .ocms-ppd:not(.ocms-ppd--one-image) .ocms-ppd__img2 { display: none; }
}
`;

function renderParallaxPortraitDuo(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const heading = String(d.heading ?? '');
  const body    = sanitizeBodyHtml(String(d.body ?? d.content ?? ''));
  const ctaText = d.ctaText ? String(d.ctaText) : '';
  const ctaUrl  = d.ctaUrl  ? String(d.ctaUrl)  : '#';
  const src1 = String(d.image1Url ?? '') || (d.image1AssetId ? ctx.resolveAsset(String(d.image1AssetId)) : '');
  const src2 = String(d.image2Url ?? '') || (d.image2AssetId ? ctx.resolveAsset(String(d.image2AssetId)) : '');
  const alt1 = String(d.image1Alt ?? '');
  const alt2 = String(d.image2Alt ?? '');
  // ctx.props directly, never `d` — `animation` is a LOOK property, never
  // overridable by ctx.data (see resolveAnimationClass's doc comment).
  // Applied to the text column, mirroring hero-split's own choice — the two
  // image columns already carry their own scroll-driven `animation`
  // (ocms-ppd-slow/-fast), so stacking a second `animation:` shorthand onto
  // either of them via a separate class selector would override, not layer.
  const animationClass = resolveAnimationClass(ctx.props);

  // One-image mode, 2026-10-06 — mirrors about-story's own isOneImage fix
  // (2026-10-01, see renderAboutStory's own comment for the full
  // rationale): each wrapper div is now built conditionally, not just its
  // inner <img>, so a caller passing only one of image1Url/image1AssetId or
  // image2Url/image2AssetId gets a real single-image layout — no empty
  // wrapper div left occupying its own grid track (dead space). Both-image
  // callers are byte-identical to before (confirmed via direct literal
  // comparison).
  //
  // Zero-image callers are NOT byte-identical, and round 3 correction:
  // this is NOT dormant. Round 2 of this same review wrongly claimed "no
  // real caller anywhere in this codebase currently renders this
  // component with zero images" — round 3 found that claim false: the
  // 'spoke-article' preset template (templates/presets/spoke-article.ts)
  // registers this exact component as a required:false slot with no
  // default props, and the real page-creation route
  // (apps/web/src/app/api/cms/views/route.ts) creates every template
  // slot with props:undefined — so any admin creating a page from that
  // already-shipped preset hits the zero-image path live, before adding
  // any content. The old code always rendered both EMPTY wrapper divs
  // (only the inner <img> was conditional), which — combined with the
  // unmodified 3-track grid — at least placed .text in its correct,
  // intended column (3 of 3). This version renders NEITHER wrapper div,
  // which on its own would leave .text alone in track 1 with the other
  // two tracks empty (63% dead space) — a real, live-reachable
  // regression versus the old behavior, not merely "untested." Fixed:
  // see the new ocms-ppd--no-image modifier below, parallel to
  // --one-image, collapsing to a single full-width track. XOR drives
  // --one-image specifically (not "not both"), matching about-story's
  // own isOneImage convention — exactly one image present is what
  // triggers the one-image treatment; zero images triggers the separate
  // --no-image treatment instead.
  const isOneImage = Boolean(src1) !== Boolean(src2);
  const isNoImage = !src1 && !src2;
  const img1Html = src1 ? `<div class="ocms-ppd__img1">
    <img src="${escapeHtml(src1)}" alt="${escapeHtml(alt1)}" loading="lazy">
  </div>` : '';
  const img2Html = src2 ? `<div class="ocms-ppd__img2">
    <img src="${escapeHtml(src2)}" alt="${escapeHtml(alt2)}" loading="lazy">
  </div>` : '';
  const sectionClass = [
    'ocms-ppd',
    isOneImage ? 'ocms-ppd--one-image' : '',
    isNoImage ? 'ocms-ppd--no-image' : '',
  ].filter(Boolean).join(' ');

  return `<section class="${sectionClass}">
  ${img1Html}
  ${img2Html}
  <div class="ocms-ppd__text${animationClass}">
    ${eyebrow ? `<span class="ocms-ppd__eyebrow">${escapeHtml(eyebrow)}</span>` : ''}
    ${heading ? `<h2 class="ocms-ppd__heading">${escapeHtml(heading)}</h2>` : ''}
    ${body ? `<div class="ocms-ppd__body">${body}</div>` : ''}
    ${ctaText ? `<div class="ocms-ppd__cta"><a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-feature-btn">${escapeHtml(ctaText)}</a></div>` : ''}
  </div>
</section>`;
}

registerSection(
  {
    id: 'parallax-portrait-duo',
    name: 'Parallax Portrait Duo',
    description: 'Cream-background three-column section: two staggered portrait images left, body text right (CSS Grid auto-placement in image1, image2, text DOM order — corrected 2026-10-06, the description previously said the opposite of the real layout), independent scroll-driven parallax rates on each image. Providing only ONE of image1/image2 switches to a two-column layout (the single remaining image + text, equal outer margins, no empty track, at every breakpoint). Providing NEITHER image is also fully supported — the text alone fills the full section width, no empty columns left behind.',
    category: 'content',
    expectedDataSource: 'static',
    requiredProps: [],
    optionalProps: ['eyebrow', 'heading', 'body', 'ctaText', 'ctaUrl', 'image1Url', 'image1AssetId', 'image1Alt', 'image2Url', 'image2AssetId', 'image2Alt', 'animation'],
  },
  renderParallaxPortraitDuo,
  parallaxPortraitDuoCSS,
);

// ===========================================
// CLIP REVEAL HERO
// ===========================================
// Same sticky clip-path reveal mechanic as Clip Reveal Header
// (base photo + overlay image wiped in via scroll-driven clip-path),
// stripped of the eyebrow/heading above it and stretched edge-to-edge.
// Clip Reveal Header pins its assets inside a fixed 1368px column with
// 36px margins; this version uses width:100% (not the literal 100vw unit,
// which double-counts the scrollbar gutter on some browsers and causes
// a horizontal scrollbar) so the images are genuinely full-bleed.

const clipRevealHeroCSS = `
.ocms-crh {
  position: relative;
  width: 100%;
  background: var(--feature-cream, rgb(243,240,236));
}
.ocms-crh__wrapper {
  position: relative;
  width: 100%;
  height: 220vh;
  height: 220svh;
}
.ocms-crh__assets {
  position: sticky;
  top: 0;
  height: 100vh;
  height: 100dvh;
  width: 100%;
  overflow: hidden;
  display: block;
}
.ocms-crh__mask {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
}
.ocms-crh__base,
.ocms-crh__overlay {
  display: block;
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.ocms-crh__overlay {
  background: var(--feature-cream, rgb(243,240,236));
}
@keyframes ocms-crh-reveal {
  from { clip-path: inset(0 0 100%); }
  to   { clip-path: inset(0 0 0%); }
}
`;

function renderClipRevealHero(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const baseSrc = d.baseImageUrl
    ? String(d.baseImageUrl)
    : (d.baseImageAssetId ? ctx.resolveAsset(String(d.baseImageAssetId)) : '');
  const overlaySrc = d.overlayImageUrl
    ? String(d.overlayImageUrl)
    : (d.overlayImageAssetId ? ctx.resolveAsset(String(d.overlayImageAssetId)) : '');
  const baseAlt = String(d.baseAlt ?? '');
  const overlayAlt = String(d.overlayAlt ?? baseAlt);
  if (!baseSrc) return '';
  // ctx.props directly, never `d` — `animation` is a LOOK property, never
  // overridable by ctx.data (see resolveAnimationClass's doc comment).
  // Applied to .ocms-crh__wrapper (the outermost content container inside
  // <section>) — the overlay image already carries its own scroll-driven
  // `animation` (ocms-crh-reveal) via inline per-instance CSS, so adding a
  // second `animation:` shorthand to it via a separate class would override,
  // not layer.
  const animationClass = resolveAnimationClass(ctx.props);

  const cls = `ocms-crh-${idSafe(ctx.slotName)}`;
  const tl = `--crh-tl-${idSafe(ctx.slotName)}`;

  const inlineCSS = [
    `.${cls} { view-timeline: ${tl} block; }`,
    `.${cls} .ocms-crh__overlay { animation: ocms-crh-reveal linear both; animation-timeline: ${tl}; animation-range: cover 15% cover 85%; }`,
    `@supports not (animation-timeline: view()) { .${cls} .ocms-crh__overlay { animation: none; clip-path: none; } }`,
  ].join('\n');

  return `<style>${inlineCSS}</style>
<section class="ocms-crh ${cls}">
  <div class="ocms-crh__wrapper${animationClass}">
    <div class="ocms-crh__assets">
      <div class="ocms-crh__mask">
        <img class="ocms-crh__base" src="${escapeHtml(baseSrc)}" alt="${escapeHtml(baseAlt)}" loading="eager">
        ${overlaySrc ? `<img class="ocms-crh__overlay" src="${escapeHtml(overlaySrc)}" alt="${escapeHtml(overlayAlt)}" loading="lazy">` : ''}
      </div>
    </div>
  </div>
</section>`;
}

registerSection(
  {
    id: 'clip-reveal-hero',
    name: 'Clip Reveal Hero',
    description: 'Full-bleed, edge-to-edge version of Clip Reveal Header with no eyebrow/heading: sticky base photo + overlay image wiped in via scroll-driven clip-path. Opening panel for hub and landing pages.',
    category: 'visual',
    expectedDataSource: 'static',
    requiredProps: ['baseImageUrl'],
    optionalProps: ['baseImageAssetId', 'overlayImageUrl', 'overlayImageAssetId', 'baseAlt', 'overlayAlt', 'animation'],
  },
  renderClipRevealHero,
  clipRevealHeroCSS,
);

const darkEditorialSplitCSS = `
/* ============================================
   Dark Editorial Split
   ============================================
   Charcoal full-height section. Left 58%: hero image (image1),
   full-bleed, parallax pan (rises 60px across the scroll range).
   Right 42%: eyebrow + heading + prose at top; portrait image
   (image2) anchored bottom-right with opposing parallax (drops 80px).
   overflow:clip on the section contains both parallax motions.

   Reference: the reference design's approach section 4 — same dark split,
   same full-height hero left, same stacked content-then-portrait right. */
.ocms-des {
  min-height: 100vh;
  background: rgb(18, 18, 18);
  color: rgb(255, 255, 255);
  display: grid;
  grid-template-columns: 58fr 42fr;
  overflow: clip;
}
/* --flipped (2026-10-02): big picture right, text left. DOM order is
   untouched (__hero still comes first in the markup) — only its GRID
   placement moves, via the CSS order property (CSS Grid auto-placement
   respects order the same way flexbox does, since neither child has an
   explicit grid-column of its own to override). Column widths swap to
   match: __right (now visually first/left) gets the narrower 42fr
   track, __hero (now visually second/right) keeps the wider 58fr track.
   Placed outside any media query so it applies at the mobile stacked
   layout too (@media max-width:900px below switches .ocms-des to flex,
   where order works identically) — a flip should hold at every width,
   not just desktop. */
.ocms-des--flipped {
  grid-template-columns: 42fr 58fr;
}
.ocms-des--flipped .ocms-des__hero {
  order: 2;
}
.ocms-des--flipped .ocms-des__right {
  order: 1;
}
.ocms-des__hero {
  position: relative;
  min-height: 100vh;
  overflow: clip;
}
/* Image is 120px taller than the container (60px each side) so the
   parallax pan never reveals background at the edges. */
.ocms-des__hero img {
  position: absolute;
  inset: -60px 0;
  width: 100%;
  height: calc(100% + 120px);
  object-fit: cover;
  display: block;
}
.ocms-des__right {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 90px 72px 72px 72px;
  min-height: 100vh;
  gap: 60px;
}
.ocms-des__text { }
.ocms-des__eyebrow {
  display: block;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(255,255,255,0.42);
  margin-bottom: 36px;
}
.ocms-des__eyebrow::before { display: none; }
.ocms-des__heading {
  font-size: 52px;
  font-weight: 300;
  line-height: 1.06;
  letter-spacing: -1.5px;
  color: rgb(255, 255, 255);
  margin: 0 0 32px 0;
}
.ocms-des__body {
  font-size: 15px;
  font-weight: 400;
  line-height: 1.65;
  color: rgba(255,255,255,0.52);
}
.ocms-des__body p { margin: 0 0 16px 0; }
.ocms-des__body p:last-child { margin-bottom: 0; }
.ocms-des__portrait {
  position: relative;
  width: 78%;
  aspect-ratio: 4 / 5;
  overflow: clip;
  align-self: flex-end;
}
/* Same 80px oversize per side (160px total) as the portrait's parallax travel. */
.ocms-des__portrait img {
  position: absolute;
  inset: -80px 0;
  width: 100%;
  height: calc(100% + 160px);
  object-fit: cover;
  display: block;
}
/* Hero rises 60px (pans upward), portrait drops 80px — opposing directions
   create depth as the section scrolls through the viewport. */
@keyframes ocms-as-hero-rise {
  from { transform: translateY(60px); }
  to   { transform: translateY(-60px); }
}
@keyframes ocms-as-portrait-drop {
  from { transform: translateY(-80px); }
  to   { transform: translateY(80px); }
}
.ocms-des__hero img {
  animation: ocms-as-hero-rise linear both;
  animation-timeline: view();
  animation-range: cover 0% cover 100%;
}
.ocms-des__portrait {
  animation: ocms-as-portrait-drop linear both;
  animation-timeline: view();
  animation-range: cover 0% cover 100%;
}
@supports not (animation-timeline: view()) {
  .ocms-des__hero img,
  .ocms-des__portrait { animation: none; transform: none; }
}
@media (max-width: 1100px) {
  .ocms-des__right { padding: 72px 48px 60px 54px; }
  .ocms-des__heading { font-size: 42px; }
}
@media (max-width: 900px) {
  .ocms-des {
    display: flex;
    flex-direction: column;
  }
  .ocms-des__hero {
    min-height: 60vw;
    aspect-ratio: 16 / 9;
  }
  .ocms-des__right {
    min-height: unset;
    padding: 60px 24px 60px 24px;
    gap: 48px;
  }
  .ocms-des__portrait { width: 60%; }
  .ocms-des__hero img,
  .ocms-des__portrait { animation: none; transform: none; }
}
@media (max-width: 600px) {
  .ocms-des__heading { font-size: 34px; letter-spacing: -0.8px; }
  .ocms-des__right { padding: 48px 20px 48px 20px; }
  .ocms-des__portrait { width: 75%; }
}
`;

function renderDarkEditorialSplit(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const heading = String(d.heading ?? '');
  const body = sanitizeBodyHtml(String(d.body ?? d.content ?? ''));
  const image1Url = String(d.image1Url ?? '');
  const image1AssetId = String(d.image1AssetId ?? '');
  const image2Url = String(d.image2Url ?? '');
  const image2AssetId = String(d.image2AssetId ?? '');
  const src1 = image1Url || (image1AssetId ? ctx.resolveAsset(image1AssetId) : '');
  const src2 = image2Url || (image2AssetId ? ctx.resolveAsset(image2AssetId) : '');
  const alt1 = String(d.image1Alt ?? '');
  const alt2 = String(d.image2Alt ?? '');
  // ctx.props directly, never `d` — `animation` is a LOOK property, never
  // overridable by ctx.data (see resolveAnimationClass's doc comment).
  // Applied to the text column, mirroring hero-split's own choice — the hero
  // image and portrait image already carry their own scroll-driven
  // `animation` (ocms-as-hero-rise/-portrait-drop), so stacking a second
  // `animation:` shorthand onto either via a separate class would override,
  // not layer.
  const animationClass = resolveAnimationClass(ctx.props);
  // flip, 2026-10-02 (Max: "make a variation of this. I want you to flip
  // it so the big picture is on the right and the text is on the left").
  // ctx.props directly too, never `d` — a structural/design choice
  // (LOOK), same category as `animation` above, never overridable by a
  // dynamic ctx.data source. CSS-only (--flipped modifier, see CSS
  // below): DOM order is untouched, so the .ocms-des__hero's own
  // parallax-pan image and .ocms-des__portrait's opposing parallax-drop
  // keep working unchanged in either orientation (both are vertical
  // Y-axis motions, independent of which horizontal side they land on).
  const flip = ctx.props.flip === true;
  const sectionClass = `ocms-des${flip ? ' ocms-des--flipped' : ''}`;

  return `<section class="${sectionClass}">
  <div class="ocms-des__hero">
    ${src1 ? `<img src="${escapeHtml(src1)}" alt="${escapeHtml(alt1)}" loading="eager" />` : ''}
  </div>
  <div class="ocms-des__right">
    <div class="ocms-des__text${animationClass}">
      ${eyebrow ? `<span class="ocms-des__eyebrow">${escapeHtml(eyebrow)}</span>` : ''}
      ${heading ? `<h2 class="ocms-des__heading">${escapeHtml(heading).replace(/\n/g, '<br>')}</h2>` : ''}
      ${body ? `<div class="ocms-des__body">${body}</div>` : ''}
    </div>
    ${src2 ? `<div class="ocms-des__portrait"><img src="${escapeHtml(src2)}" alt="${escapeHtml(alt2)}" loading="lazy" /></div>` : ''}
  </div>
</section>`;
}

registerSection(
  {
    id: 'dark-editorial-split',
    name: 'Dark Editorial Split',
    description: 'Dark full-height editorial split: hero image left (58%, parallax pan), eyebrow + heading + body text top-right, portrait image bottom-right (opposing parallax). flip:true mirrors the whole layout (picture right, text left).',
    category: 'content',
    expectedDataSource: 'static',
    requiredProps: ['body'],
    optionalProps: ['eyebrow', 'heading', 'image1Url', 'image1AssetId', 'image2Url', 'image2AssetId', 'image1Alt', 'image2Alt', 'flip', 'animation'],
  },
  renderDarkEditorialSplit,
  darkEditorialSplitCSS,
);

const workGridCSS = `
/* ============================================
   Editorial Hover Grid — alitwotimes.com-style
   ============================================
   Cream bg, 12-col grid with 0.694vw gaps.
   Five layout variants (a–e) for organic composition.
   Hover: gradient + image scale + label reveal.
   Mobile: single-column stack, labels always visible. */
.ocms-work-grid {
  background: rgb(243,240,236);
  padding: 120px 6.25vw;
}
.ocms-work-grid__eyebrow {
  display: block;
  font-size: 11px;
  font-weight: 400;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgba(33,35,37,0.45);
  margin-bottom: 48px;
}
.ocms-work-grid__row {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  column-gap: 0.694vw;
  margin-bottom: 0.694vw;
}
.ocms-work-grid__row:last-child { margin-bottom: 0; }

/* Layout a — single centred image (5 cols) */
.ocms-work-grid__row--a .ocms-work-grid__block {
  height: 20.278vw;
  grid-column: 5 / 10;
}
/* Layout b — large right (6 cols) + small left (4 cols, bottom-aligned) */
.ocms-work-grid__row--b .ocms-work-grid__block:nth-child(1) {
  height: 32.5vw;
  grid-column: 7 / 13;
}
.ocms-work-grid__row--b .ocms-work-grid__block:nth-child(2) {
  height: 21.528vw;
  grid-column: 3 / 7;
  align-self: end;
}
/* Layout c — large left (6 cols) + small right (4 cols, bottom-aligned) */
.ocms-work-grid__row--c .ocms-work-grid__block:nth-child(1) {
  height: 32.569vw;
  grid-column: 3 / 9;
}
.ocms-work-grid__row--c .ocms-work-grid__block:nth-child(2) {
  height: 21.458vw;
  grid-column: 9 / 13;
  align-self: end;
}
/* Layout d — single wide, slightly left of centre (7 cols) */
.ocms-work-grid__row--d .ocms-work-grid__block {
  height: 28.472vw;
  grid-column: 4 / 11;
}
/* Layout e — two equal side by side (5 cols each) */
.ocms-work-grid__row--e .ocms-work-grid__block:nth-child(1) {
  height: 20.278vw;
  grid-column: 3 / 8;
}
.ocms-work-grid__row--e .ocms-work-grid__block:nth-child(2) {
  height: 20.278vw;
  grid-column: 8 / 12;
}

/* Block base */
.ocms-work-grid__block {
  position: relative;
  overflow: hidden;
}
/* Hover gradient overlay */
.ocms-work-grid__block::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(0,0,0,0.52) 0%, rgba(0,0,0,0.08) 50%, transparent 80%);
  opacity: 0;
  transition: opacity 0.4s ease;
  pointer-events: none;
  z-index: 2;
}
.ocms-work-grid__block:hover::after { opacity: 1; }

.ocms-work-grid__img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.7s cubic-bezier(0.25, 0.46, 0.45, 0.94);
}
.ocms-work-grid__block:hover .ocms-work-grid__img { transform: scale(1.04); }

.ocms-work-grid__label {
  position: absolute;
  bottom: 24px;
  left: 24px;
  opacity: 0;
  transform: translateY(10px);
  transition: opacity 0.35s ease, transform 0.35s ease;
  pointer-events: none;
  z-index: 3;
  color: rgb(252,246,244);
}
.ocms-work-grid__block:hover .ocms-work-grid__label {
  opacity: 1;
  transform: translateY(0);
}
.ocms-work-grid__label-category {
  display: block;
  font-size: 10px;
  font-weight: 400;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  opacity: 0.65;
  margin-bottom: 7px;
}
.ocms-work-grid__label-title {
  display: block;
  font-size: clamp(16px, 1.667vw, 28px);
  font-weight: 300;
  letter-spacing: -0.02em;
  line-height: 1;
}

/* Mobile: stack to single column, always show labels */
@media (max-width: 900px) {
  .ocms-work-grid { padding: 72px 24px; }
  .ocms-work-grid__row {
    display: block;
    margin-bottom: 12px;
  }
  .ocms-work-grid__block {
    width: 100%;
    height: 62.5vw !important;
    grid-column: unset !important;
    align-self: auto !important;
    margin-bottom: 12px;
    display: block;
  }
  .ocms-work-grid__row:last-child .ocms-work-grid__block:last-child { margin-bottom: 0; }
  .ocms-work-grid__block::after { opacity: 1; }
  .ocms-work-grid__label { opacity: 1; transform: none; }
}
`;

type WorkGridBlock = {
  imageUrl?: string;
  imageAssetId?: string;
  imageAlt?: string;
  category?: string;
  title?: string;
  url?: string;
};
type WorkGridRow = {
  layout?: string;
  blocks?: WorkGridBlock[];
};

function renderWorkGrid(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const rows = (d.rows as WorkGridRow[] | undefined) ?? [];
  // ctx.props directly, never `d` — `animation` is a LOOK property, never
  // overridable by ctx.data (see resolveAnimationClass's doc comment).
  // Applied to the <section> root itself — this is a full-bleed grid with no
  // single text/image column to prefer (unlike hero-split), and none of its
  // rows/blocks carry a scroll-driven `animation` of their own (only hover
  // `transition`s), so there is nothing for it to override.
  const animationClass = resolveAnimationClass(ctx.props);

  const rowsHtml = rows.map((row) => {
    const layout = String(row.layout ?? 'd');
    const blocks = row.blocks ?? [];
    const blocksHtml = blocks.map((block) => {
      const src = String(block.imageUrl ?? '') || (block.imageAssetId ? ctx.resolveAsset(String(block.imageAssetId)) : '');
      const alt = String(block.imageAlt ?? '');
      const category = String(block.category ?? '');
      const title = String(block.title ?? '');
      const url = String(block.url ?? '');
      const imgHtml = src ? `<img class="ocms-work-grid__img" src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy">` : '';
      const labelHtml = (category || title) ? `<div class="ocms-work-grid__label">
          ${category ? `<span class="ocms-work-grid__label-category">${escapeHtml(category)}</span>` : ''}
          ${title ? `<span class="ocms-work-grid__label-title">${escapeHtml(title)}</span>` : ''}
        </div>` : '';
      const inner = `${imgHtml}${labelHtml}`;
      return url
        ? `<a class="ocms-work-grid__block" href="${escapeHtml(safeHref(url))}">${inner}</a>`
        : `<div class="ocms-work-grid__block">${inner}</div>`;
    }).join('\n        ');
    return `<div class="ocms-work-grid__row ocms-work-grid__row--${escapeHtml(layout)}">
      ${blocksHtml}
    </div>`;
  }).join('\n    ');

  return `<section class="ocms-work-grid ocms-feature${animationClass}">
  ${eyebrow ? `<span class="ocms-work-grid__eyebrow">${escapeHtml(eyebrow)}</span>` : ''}
  ${rowsHtml}
</section>`;
}

registerSection(
  {
    id: 'editorial-hover-grid',
    name: 'Editorial Hover Grid',
    description: 'Organic editorial image grid — 5 layout variants (a–e), cream bg, hover gradient + label reveal + image scale. Based on alitwotimes.com Selected Work.',
    category: 'visual',
    expectedDataSource: 'static',
    requiredProps: ['rows'],
    optionalProps: ['eyebrow', 'animation'],
  },
  renderWorkGrid,
  workGridCSS,
);

// ===========================================
// APERTURE WIPE SLIDER
// ===========================================
const workSliderCSS = `
/* ============================================
   Aperture Wipe Slider — scroll-driven
   ============================================
   Track height = N × 100vh. Section sticks to viewport top
   while the track scrolls past. Each slide wipes in from the
   right via clip-path, driven by the track's named view-timeline.
   Counter lives inside each slide. No JS, no radio inputs.
   Range formula: slide i → cover(100i/(N+1))% to cover(100(i+1)/(N+1))%. */
.ocms-work-slider__track {
  position: relative;
}
.ocms-work-slider {
  position: sticky;
  top: 0;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: rgb(33,35,37);
  user-select: none;
}
.ocms-work-slider__slide {
  position: absolute;
  inset: 0;
}
.ocms-work-slider__media {
  position: absolute;
  inset: 0;
}
.ocms-work-slider__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ocms-work-slider__gradient {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    rgba(20,19,18,0.72) 0%,
    rgba(20,19,18,0.2) 45%,
    transparent 75%
  );
  pointer-events: none;
}
.ocms-work-slider__content {
  position: absolute;
  bottom: 60px;
  left: 60px;
  right: 60px;
}
.ocms-work-slider__category {
  display: block;
  overflow: hidden;
  margin-bottom: 16px;
}
.ocms-work-slider__category-inner {
  display: block;
  font-size: 11px;
  font-weight: 400;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgba(252,246,244,0.6);
}
.ocms-work-slider__title-clip {
  overflow: hidden;
}
.ocms-work-slider__title {
  display: block;
  font-size: clamp(32px, 5.556vw, 80px);
  font-weight: 300;
  letter-spacing: -0.03em;
  line-height: 1.05;
  color: rgb(252,246,244);
  padding-bottom: 0.2em;
}
.ocms-work-slider__counter {
  position: absolute;
  bottom: 64px;
  right: 60px;
  font-size: 11px;
  font-weight: 400;
  letter-spacing: 0.1em;
  color: rgba(252,246,244,0.45);
  pointer-events: none;
}
@keyframes ocms-ws-wipe-in {
  from { clip-path: inset(0 0 0 100%); }
  to   { clip-path: inset(0 0 0 0%); }
}
@keyframes ocms-ws-text-in {
  from { transform: translateY(100%); }
  to   { transform: translateY(0); }
}
@supports not (animation-timeline: view()) {
  .ocms-work-slider__track { height: 100vh !important; }
  .ocms-work-slider { position: relative; }
  .ocms-work-slider__slide { clip-path: none !important; }
}
@media (max-width: 600px) {
  .ocms-work-slider__content { bottom: 48px; left: 24px; right: 24px; }
  .ocms-work-slider__counter { right: 24px; bottom: 52px; }
  .ocms-work-slider__title { font-size: clamp(28px, 9vw, 48px); }
}
`;

type SliderItem = {
  imageUrl?: string;
  imageAssetId?: string;
  imageAlt?: string;
  category?: string;
  title?: string;
  url?: string;
};

function renderWorkSlider(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const items = (d.items as SliderItem[] | undefined) ?? [];
  const total = items.length;
  const id = `ws-${idSafe(ctx.slotName)}`;
  // ctx.props directly, never `d` — `animation` is a LOOK property, never
  // overridable by ctx.data (see resolveAnimationClass's doc comment).
  // Applied to the <section> root itself — direct children are the
  // individually-timed slides (each already carrying its own scroll-driven
  // `animation` via inline per-instance CSS), so there is no single
  // text/image "primary content" column to prefer the way hero-split has.
  const animationClass = resolveAnimationClass(ctx.props);

  const slidesHtml = items.map((item, i) => {
    const src = String(item.imageUrl ?? '') || (item.imageAssetId ? ctx.resolveAsset(String(item.imageAssetId)) : '');
    const alt = String(item.imageAlt ?? '');
    const category = String(item.category ?? '');
    const title = String(item.title ?? '');
    const counter = total > 1 ? `${String(i + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}` : '';
    return `<div id="${id}-slide-${i}" class="ocms-work-slider__slide">
    <div class="ocms-work-slider__media">
      ${src ? `<img class="ocms-work-slider__img" src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="${i === 0 ? 'eager' : 'lazy'}">` : ''}
    </div>
    <div class="ocms-work-slider__gradient"></div>
    <div class="ocms-work-slider__content">
      <span class="ocms-work-slider__category"><span class="ocms-work-slider__category-inner">${escapeHtml(category)}</span></span>
      <div class="ocms-work-slider__title-clip"><span class="ocms-work-slider__title">${escapeHtml(title)}</span></div>
    </div>
    ${counter ? `<span class="ocms-work-slider__counter">${counter}</span>` : ''}
  </div>`;
  }).join('\n  ');

  // Per-instance CSS: named view-timeline on track + per-slide wipe animations.
  // Slide 0 = base layer (z:1). Slides 1..N-1 wipe in from right via clip-path.
  // Range formula: slide i covers cover(100i/(N+1))% → cover(100(i+1)/(N+1))%.
  const instanceCSS = [
    `#${id}-track{view-timeline-name:--ws-${id};view-timeline-axis:block;}`,
    `#${id}-slide-0{z-index:1;}`,
    ...items.slice(1).map((_, j) => {
      const i = j + 1;
      const start = (100 * i / (total + 1)).toFixed(2);
      const end = (100 * (i + 1) / (total + 1)).toFixed(2);
      return [
        `#${id}-slide-${i}{z-index:${i + 1};clip-path:inset(0 0 0 100%);animation:ocms-ws-wipe-in linear both;animation-timeline:--ws-${id};animation-range:cover ${start}% cover ${end}%;}`,
        `#${id}-slide-${i} .ocms-work-slider__category-inner{animation:ocms-ws-text-in linear both;animation-timeline:--ws-${id};animation-range:cover ${start}% cover ${end}%;}`,
        `#${id}-slide-${i} .ocms-work-slider__title{animation:ocms-ws-text-in linear both;animation-timeline:--ws-${id};animation-range:cover ${start}% cover ${end}%;}`,
      ].join('');
    }),
  ].join('');

  return `<div id="${id}-track" class="ocms-work-slider__track" style="height:calc(${total} * 100vh)">
  <style>${instanceCSS}</style>
  <section class="ocms-work-slider ocms-feature${animationClass}">
  ${slidesHtml}
  </section>
</div>`;
}

registerSection(
  {
    id: 'aperture-wipe-slider',
    name: 'Aperture Wipe Slider',
    description: 'Full-viewport dark slider — slides crossfade, category badge clips in from below, title aperture-wipes on transition. Prev/next buttons + counter.',
    category: 'visual',
    expectedDataSource: 'static',
    requiredProps: ['items'],
    optionalProps: ['animation'],
  },
  renderWorkSlider,
  workSliderCSS,
);

// ===========================================
// SCROLL COVER STACK
// ===========================================
const scrollCoverStackCSS = `
/* ============================================
   Scroll Cover Stack — studiod.nu-style x-ray wipe
   ============================================
   Each card's ENTIRE presentation — cover image, text, thumbnail — is one
   unit pinned to the same fixed on-screen position (position:sticky, top:0,
   full viewport height). Card i+1's whole unit sits on a higher z-index
   layer than card i's, but starts fully clipped away (inset(100% 0 0 0) —
   collapsed to nothing at its own bottom edge). As you scroll, a single
   clip-path boundary rises: below the boundary you see card i+1's pinned
   content (image+text+thumbnail together, revealed as one), above it you
   still see card i's identical-position content, completely untouched.
   Both cards are always rendered at the EXACT same screen coordinates —
   nothing slides independently; only the shared clip boundary moves. Once
   the boundary reaches the top (card i+1 fully revealed), card i+1 is now
   the "locked" card and the same handoff repeats for card i+2 rising over
   it. This is a pure-CSS reconstruction of an effect originally built with
   a per-frame JS clip-path computed from live element positions — the JS
   version is not usable here (this codebase enforces zero <script> tags
   in custom sections), so the timing below uses a named view-timeline on
   the shared list with precise per-card percentages instead (see
   instanceCSS in the render function) rather than the JS's live geometry
   or any element's own implicit view() entry/exit phase detection (tried
   first; unreliable for this overlapping-panel structure). */
.ocms-scs {
  background: rgb(255,255,255);
  overflow: clip;
}
.ocms-scs__list {
  display: flex;
  flex-direction: column;
}
.ocms-scs__item {
  height: 100vh;
  position: relative;
  display: block;
  text-decoration: none;
  color: inherit;
}
/* No background here — deliberately transparent. Each item's z-index
   stacks it above earlier items so its panel/sticky content paints over
   them, but the item box ITSELF must not have an opaque background: the
   panels of earlier (lower z-index) cards physically extend INTO this
   item's own normal-flow territory (that's the whole point — see the
   panel geometry below), and an opaque item background would paint over
   that still-visible earlier content everywhere this item hasn't yet
   revealed anything of its own — exactly the "card 2 blocks card 1"
   bug this fixes. The section-level background (below) is the only
   fallback white needed, for the page before/after the whole stack. */
/* Panel: absolute container housing the sticky card. z-index:2+i keeps
   later cards painting above earlier ones. First card: top:0, height:200vh
   (its own 100vh + a 100vh tail reaching into card 2's space). Middle
   cards: top:-100vh, height:300vh (reaches back into the previous card,
   through its own, into the next). Last card: top:-100vh, height:200vh
   (reaches back into the previous card, through its own, no tail needed
   since nothing follows). */
.ocms-scs__panel {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 200vh;
  pointer-events: none;
}
.ocms-scs__item:not(:first-child) .ocms-scs__panel {
  top: -100vh;
}
.ocms-scs__item:not(:first-child):not(:last-child) .ocms-scs__panel {
  height: 300vh;
}
/* Sticky: the whole card — cover, info, thumbnail — pinned together as one
   unit, clipped as one unit. clip-path default (100% top inset) hides it
   completely until this card's own reveal range begins. */
.ocms-scs__sticky {
  position: sticky;
  top: 0;
  height: 100vh;
  pointer-events: auto;
  overflow: clip;
  clip-path: inset(0 0 0 0);
}
.ocms-scs__item:not(:first-child) .ocms-scs__sticky {
  clip-path: inset(100% 0 0 0);
}
/* Wipe IN: reveals bottom-to-top (top inset shrinks, bottom edge fixed at
   this card's own bottom) as this card's reveal range is scrolled through.
   Every card except the first has one. */
@keyframes ocms-scs-wipe-in {
  from { clip-path: inset(100% 0 0 0); }
  to   { clip-path: inset(0 0 0 0); }
}
@supports not (animation-timeline: view()) {
  .ocms-scs__panel {
    position: relative;
    top: 0 !important;
    height: auto !important;
  }
  .ocms-scs__sticky {
    position: relative;
    clip-path: none !important;
  }
}
.ocms-scs__cover {
  position: absolute;
  inset: 0;
}
.ocms-scs__cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
/* Text overlay: transform centers the block exactly at 50vh regardless of
   viewport height. No gradient — text-shadow alone (a gradient here would
   darken the zone where the next card's cover rises, hiding the wipe). */
.ocms-scs__info {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  left: 118px;
  width: 600px;
  z-index: 1;
}
.ocms-scs__category {
  display: block;
  font-size: 16px;
  font-weight: 400;
  line-height: 24px;
  color: rgb(255,255,255);
  margin-bottom: 8px;
  text-shadow: 0 1px 12px rgba(0,0,0,0.6);
}
.ocms-scs__title {
  font-size: 96px;
  font-weight: 300;
  line-height: 96px;
  letter-spacing: -3px;
  color: rgb(255,255,255);
  margin: 0;
  text-shadow: 0 2px 40px rgba(0,0,0,0.7), 0 1px 8px rgba(0,0,0,0.5);
}
.ocms-scs__thumbnail {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  left: 817px;
  width: 418px;
  height: 433px;
  overflow: clip;
  z-index: 1;
}
.ocms-scs__thumbnail img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
@media (max-width: 1200px) {
  .ocms-scs__thumbnail { display: none; }
  .ocms-scs__info { width: calc(100% - 80px); }
}
@media (max-width: 900px) {
  .ocms-scs__item {
    height: auto;
    aspect-ratio: 4 / 3;
    overflow: clip;
  }
  .ocms-scs__panel {
    position: relative;
    height: auto;
    top: 0 !important;
  }
  .ocms-scs__sticky {
    position: relative;
    height: 100%;
    clip-path: none !important;
  }
  .ocms-scs__info {
    top: auto;
    bottom: 40px;
    left: 24px;
    width: calc(100% - 48px);
    transform: none;
  }
  .ocms-scs__title {
    font-size: 48px;
    line-height: 52px;
    letter-spacing: -1.5px;
  }
}
@media (max-width: 600px) {
  .ocms-scs__info {
    bottom: 28px;
    left: 20px;
    width: calc(100% - 40px);
  }
  .ocms-scs__title {
    font-size: 36px;
    line-height: 40px;
    letter-spacing: -1px;
  }
  .ocms-scs__category { font-size: 13px; }
}
`;

type ShowcaseItem = {
  coverUrl?: string;
  coverAssetId?: string;
  thumbnailUrl?: string;
  thumbnailAssetId?: string;
  category?: string;
  title?: string;
  url?: string;
  coverAlt?: string;
  thumbnailAlt?: string;
};

function renderScrollCoverStack(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const items = (d.items as ShowcaseItem[] | undefined) ?? [];
  const total = items.length;
  if (total === 0) return '';
  const id = `scs-${idSafe(ctx.slotName)}`;
  // ctx.props directly, never `d` — `animation` is a LOOK property, never
  // overridable by ctx.data (see resolveAnimationClass's doc comment).
  // Applied to .ocms-scs__list (the outermost content container inside
  // <section>, not the section itself) — the per-card sticky panels already
  // carry their own scroll-driven `animation` (ocms-scs-wipe-in) via inline
  // per-instance CSS, so this stays off those elements to avoid overriding.
  const animationClass = resolveAnimationClass(ctx.props);

  // Cover images load eager, not lazy: each card is a full-bleed background
  // that IS the section's primary visual content, and this stack typically
  // holds only a handful of items. A late-decoding lazy image here doesn't
  // just leave a blank thumbnail — it leaves the whole card's background
  // white with its text overlay floating on nothing, which a fast scroll
  // (a normal way to move through a page) can easily trigger. Thumbnails
  // stay lazy: they're a secondary element, and a blank one is a much
  // smaller visual break than a blank full-bleed cover.
  const itemsHtml = items.map((item, i) => {
    const coverSrc = String(item.coverUrl ?? '') || (item.coverAssetId ? ctx.resolveAsset(String(item.coverAssetId)) : '');
    const thumbSrc = String(item.thumbnailUrl ?? '') || (item.thumbnailAssetId ? ctx.resolveAsset(String(item.thumbnailAssetId)) : '');
    const category = String(item.category ?? '');
    const title = String(item.title ?? '');
    const coverAlt = String(item.coverAlt ?? title);
    const thumbAlt = String(item.thumbnailAlt ?? title);

    return `<div class="ocms-scs__item" style="z-index:${i + 1}">
      <div class="ocms-scs__panel">
        <div id="${id}-sticky-${i}" class="ocms-scs__sticky">
          <div class="ocms-scs__cover">
            ${coverSrc ? `<img class="ocms-scs__cover-img" src="${escapeHtml(coverSrc)}" alt="${escapeHtml(coverAlt)}" loading="eager">` : ''}
          </div>
          <div class="ocms-scs__info">
            ${category ? `<span class="ocms-scs__category">${escapeHtml(category)}</span>` : ''}
            ${title ? `<h2 class="ocms-scs__title">${escapeHtml(title)}</h2>` : ''}
          </div>
          ${thumbSrc ? `<div class="ocms-scs__thumbnail"><img src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(thumbAlt)}" loading="lazy"></div>` : ''}
        </div>
      </div>
    </div>`;
  }).join('\n  ');

  // Named timeline on the shared list, using the `contain` range: for a
  // list taller than the viewport, "contain 0%" is the scroll position
  // where the list's top edge reaches the viewport top (card 0 exactly
  // fills the screen), and "contain 100%" is where the list's bottom edge
  // reaches the viewport bottom (the last card exactly fills the screen).
  // That span covers exactly (total-1) card-heights of real scroll, so
  // card i's own "fully revealed, now locked in" point is at i/(total-1)
  // of that range — precise and explicit, independent of any element's
  // own implicit view() entry/exit phase detection.
  //
  // Each card i (i>0) wipes in over the range ending at its own center —
  // i.e. it finishes revealing exactly when it becomes the dominant,
  // locked-in card. There's no separate wipe-out: once card i+1 starts
  // revealing (its own wipe-in), it paints above card i (higher z-index)
  // regardless of card i's own clip state, so card i doesn't need to
  // hide itself — being progressively covered by card i+1's rising edge
  // achieves that visually.
  const step = total > 1 ? 100 / (total - 1) : 0;
  const WIPE_FRACTION = 0.7; // fraction of one inter-card step spent on the reveal itself
  const instanceCSS = [
    `#${id}-list{view-timeline-name:--${id};view-timeline-axis:block;}`,
    ...items.map((_, i) => {
      if (i === 0) return '';
      const center = i * step;
      const wipeStart = (center - step * WIPE_FRACTION).toFixed(2);
      const centerStr = center.toFixed(2);
      return `#${id}-sticky-${i}{animation:ocms-scs-wipe-in linear both;animation-timeline:--${id};animation-range:contain ${wipeStart}% contain ${centerStr}%;}`;
    }),
  ].join('');

  return `<section class="ocms-scs ocms-feature">
  <style>${instanceCSS}</style>
  <div id="${id}-list" class="ocms-scs__list${animationClass}">
  ${itemsHtml}
  </div>
</section>`;
}

registerSection(
  {
    id: 'scroll-cover-stack',
    name: 'Scroll Cover Stack',
    description: 'Full-height stacking project cards — each card (cover, text, thumbnail together) pinned in place and revealed by a single clip-path wipe as the next card rises over it. Pure CSS via animation-timeline: view().',
    category: 'visual',
    expectedDataSource: 'static',
    requiredProps: ['items'],
    optionalProps: ['animation'],
  },
  renderScrollCoverStack,
  scrollCoverStackCSS,
);

// ===========================================
// VERTICAL PROCESS TRACK
// ===========================================
// A sticky viewport pins in place while a tall track scrolls past. Cards
// are stacked absolutely (all at the same position, z-index descending —
// card 0 highest, so earlier cards sit structurally above later ones).
// The card wrapper itself does NOT move — it's just a positioning/
// z-index context. Instead, its IMAGE and its TEXT PANEL each get their
// own independent animation, at different rates:
//   - image exit/settle: large distance (100vh / 15vh) — the same motion
//     the card-level version used.
//   - text exit/settle: a different, smaller distance (60vh / 40vh) —
//     deliberately NOT matching the image's, so the two visibly move at
//     their own rates instead of together as one rigid unit within the
//     card. This is the same principle as the card-vs-card parallax
//     (different-sized motions overlapping in time = depth), just
//     applied a layer deeper, to image-vs-text within a single card.
const verticalProcessTrackCSS = `
.ocms-vpt__sticky {
  position: sticky;
  top: 0;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: rgb(33, 35, 37);
}
/* No background here — deliberately transparent. This wrapper's own
   z-index sits above later cards', and once its bg/panel children have
   moved off (fast exit vs. their slower settle-in) an opaque background
   on the wrapper itself would keep painting over whatever's revealed
   underneath, regardless of the children's own position. Same root
   cause as the scroll-cover-stack fix earlier in this file. */
.ocms-vpt__card {
  position: absolute;
  inset: 0;
  height: 100%;
  width: 100%;
  overflow: clip;
}
/* Image container: full bleed by default (inset:0, matching the card).
   For coverHeight items, the render function overrides this to
   top:0/height:coverHeight instead — shrinking the CONTAINER to match
   the image, not just the image within a full-height container. That
   second approach was tried first and caused a real bug: with the
   container still full height, its own exit distance (100vh) no longer
   matched its shorter visible content, so the (700px) image finished
   leaving the viewport before the (1000px) container's exit motion
   caught up 30% later — leaving a transparent gap in the container's own
   moving frame that exposed the sticky wrapper's base background behind
   it. Shrinking the container itself, with a matching PROPORTIONAL exit
   distance (see the render function's --vpt-bg-exit-dist), means the
   container always finishes exiting in sync with its own content — no
   internal gap, regardless of height. No background on this container —
   a fallback color here (tried first, before the container-shrink fix)
   moves at the image's own rate, but the panel that's supposed to be
   masking the coverHeight gap moves faster/independently
   (vpt-text-exit/settle) — once the panel outpaces it and exits, the
   fallback color lingers behind, exposed, looking like a second blank
   panel. See .ocms-vpt__gap-fill below for the actual fix for THAT
   gap: same color, but tied to the PANEL's motion instead, since it's
   conceptually part of the panel's own backdrop, not the image's. */
.ocms-vpt__bg {
  position: absolute;
  inset: 0;
  overflow: clip;
}
/* Fills the STATIC gap (at rest, before any exit/settle motion) left
   below a coverHeight-shortened image container — moves with the SAME
   animation as the panel (not the image), so it stays in lockstep with
   whatever's actually supposed to be masking that region instead of
   lingering after the panel has already moved on. */
.ocms-vpt__gap-fill {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgb(33, 35, 37);
}
.ocms-vpt__bg img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
/* Text panel: one unified band (background + text together, not split
   into separate layers) that moves at its own independent rate — see
   vpt-text-exit/vpt-text-settle in the render function — rather than
   sharing the image's exact motion. Own charcoal background — without
   one, the image showing through beneath the text's own resting area
   would still be visible there. Full width
   (edge to edge), bottom-anchored band. Height is 43.75vh, not a fixed
   px value — a fixed height doesn't scale with screen size, so on a
   short screen (e.g. a 13" laptop) this band ends up covering a much
   bigger share of the card than on a tall one. A vh unit keeps the same
   proportion on any screen. Explicit height (taller than the content's
   own natural height) needs the flex/center pair below — without it,
   normal block flow would leave the text sitting at the top of the box
   with a bare gap underneath.
   Tried and reverted: making the panel move independently faster than
   the image during the page's normal pre-sticky-engagement scroll-into-
   view. Attempted both CSS scroll-timeline view() directly on the panel
   (produced zero motion) and a nested position:sticky panel with its
   own taller containing-block wrapper (also produced zero motion — an
   element position:sticky nested inside an ancestor that will itself
   become position:sticky doesn't appear to engage independently before
   that ancestor does). Both reverted; panel is a plain absolute,
   bottom-anchored element again, moving in lockstep with the image
   during that entrance phase, same as the image itself. */
.ocms-vpt__panel {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  width: 100%;
  height: 43.75vh;
  box-sizing: border-box;
  padding: 32px 72px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  background: rgb(33, 35, 37);
  /* z-index is set per-instance inline (see the render function) — not
     a fixed value here — so one card's panel can be placed above or
     below a DIFFERENT card's image, not just its own. */
}
.ocms-vpt__eyebrow {
  display: block;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(243, 240, 236, 0.5);
  margin-bottom: 20px;
}
.ocms-vpt__heading {
  font-size: clamp(36px, 4vw, 58px);
  font-weight: 300;
  line-height: 1.04;
  letter-spacing: -1.5px;
  color: rgb(243, 240, 236);
  margin: 0 0 24px 0;
}
.ocms-vpt__body {
  font-size: 15px;
  line-height: 1.65;
  color: rgba(243, 240, 236, 0.62);
}
.ocms-vpt__body p { margin: 0 0 14px 0; }
.ocms-vpt__body p:last-child { margin-bottom: 0; }
@supports not (animation-timeline: view()) {
  .ocms-vpt__sticky { position: relative; height: auto; overflow: visible; }
  .ocms-vpt__card { position: relative; inset: auto; height: 100vh; }
  .ocms-vpt__bg, .ocms-vpt__panel { animation: none !important; transform: none !important; }
}
@media (max-width: 900px) {
  .ocms-vpt__panel { padding: 24px 48px; }
  .ocms-vpt__heading { font-size: 36px; letter-spacing: -1px; }
}
@media (max-width: 600px) {
  .ocms-vpt__panel { padding: 20px 24px; }
  .ocms-vpt__heading { font-size: 30px; letter-spacing: -0.6px; }
}
/* Keyframe names stay static (shared across every instance) — only the
   animation-range varies per instance, set inline on #{id}-track. Same
   convention as the rest of this file: a per-instance ID-suffixed
   keyframe NAME can't be statically verified as "used" by
   automation.test.ts's orphan-keyframe check. The panel uses its own
   separate keyframes (vpt-text-exit/vpt-text-settle) rather than sharing
   the image's — it's an independent unified band, not locked to the
   image's seam. Text exits FURTHER than the image (130vh vs 100vh)
   rather than a smaller distance — an exit distance under 100vh would
   leave the outgoing panel stuck partway up the screen instead of fully
   clearing the viewport (fill-mode:both holds whatever the "to" keyframe
   leaves it at). Overshooting guarantees full clearance.
   vpt-bg-exit's distance is a CSS variable, defaulting to 100vh, so a
   coverHeight item's shrunk .bg container (see the comment on
   .ocms-vpt__bg above) can override it to its own matching height —
   the container's exit distance must equal its own size, or it finishes
   moving out of sync with everything else on the same timeline. */
@keyframes vpt-bg-exit {
  from { transform: translateY(0); }
  to   { transform: translateY(calc(-1 * var(--vpt-bg-exit-dist, 100vh))); }
}
/* Distance is a CSS variable (default 15vh), same pattern as
   vpt-bg-exit's --vpt-bg-exit-dist — lets one card's own image settle in
   over a much larger distance than the rest (see the render function's
   --vpt-bg-settle-dist override on the last card) so it visibly moves
   quicker than the others while still landing at the same "to", over
   the same time window as everyone else's settle. "to" is ALSO a
   variable (default 0, i.e. flush) — see --vpt-bg-settle-final-offset
   on the render function's last-card override, which lands it well
   above a flush fit instead, since there's no further card after it to
   hand off to. Deliberately a SEPARATE variable from vpt-text-settle's
   --vpt-text-settle-final-offset below — they used to share one
   variable, which meant overriding a card's PANEL landing spot (e.g.
   card 2's, to touch card 1's image) silently dragged that card's own
   IMAGE up by the same amount too, since both keyframes read the same
   custom property inherited from the same card element. */
@keyframes vpt-bg-settle {
  from { transform: translateY(var(--vpt-bg-settle-dist, 15vh)); }
  to   { transform: translateY(var(--vpt-bg-settle-final-offset, 0)); }
}
@keyframes vpt-text-exit {
  from { transform: translateY(0); }
  to   { transform: translateY(-130vh); }
}
/* "from" defaults to 43.75vh — matching the panel's own height (also
   43.75vh, see .ocms-vpt__panel) so this stays correct on any screen
   size. The panel rests at bottom:0/height:43.75vh, so its top edge
   sits at 56.25vh. Offsetting it down by exactly its own height puts
   that top edge precisely at the viewport's bottom edge at the START of
   the settle range — so the range's start percentage IS the moment the
   top edge first appears, with no dead zone beforehand where it's
   already off-screen further down than necessary. Overridable via
   --vpt-text-settle-dist — the last card matches it to its own image's
   --vpt-bg-settle-dist so the whole card (image + panel) genuinely
   travels as one same-rate body, not just two different rates that
   happen to land together (see the render function's last-card
   override). */
@keyframes vpt-text-settle {
  from { transform: translateY(var(--vpt-text-settle-dist, 43.75vh)); }
  to   { transform: translateY(var(--vpt-text-settle-final-offset, 0)); }
}
/* Card 0's panel only. Makes it visibly outpace the image during the
   page's normal scroll-into-view, before the sticky pin even engages —
   previously it just moved in rigid lockstep with the image during that
   phase, only starting to move independently once contain-phase exit
   (above) kicked in, reading as a sudden speed-up rather than being
   fast from the start. Uses the track's own --{id} named timeline (the
   SAME one contain-phase animations use) with the "entry" phase instead
   of "contain" — entry covers the track's own scroll-into-view, before
   sticky engages; contain covers everything after. Two earlier attempts
   failed: animation-timeline:view() directly on the panel produced zero
   motion (apparently unsupported this deep under a sticky ancestor);
   nested position:sticky on the panel also produced zero motion (a
   sticky element nested inside an ancestor that will itself become
   sticky doesn't engage independently before that ancestor does). The
   named-timeline/entry-phase route works because the TIMELINE SOURCE is
   the track itself, which isn't nested in anything sticky, even though
   the animated element (the panel) is — confirmed with a clean, isolated
   test element with no other animations before wiring this in. "from"
   (15vh) and "to" (0) must both match the boundary values of the
   contain-phase exit animation exactly (which starts at 0 given
   TEXT_HOLD_FRACTION=0) or the two would visibly jump against each
   other at the handoff instead of reading as one continuous motion. */
@keyframes vpt-panel-catchup {
  from { transform: translateY(15vh); }
  to   { transform: translateY(0); }
}
`;

interface VerticalProcessItem {
  eyebrow?: string;
  heading?: string;
  body?: string;
  coverUrl?: string;
  coverAssetId?: string;
  coverAlt?: string;
  /** Optional per-item override — CSS length (e.g. "70vh") for the cover
   * image's own height, top-anchored, instead of the default full-bleed
   * 100% of its (always full-height) container. The uncovered remainder
   * shows .ocms-vpt__bg's own charcoal background — which still moves
   * as one piece with the image during exit/settle, so it doesn't expose
   * the next card underneath. */
  coverHeight?: string;
}

function renderVerticalProcessTrack(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const items = (d.items as VerticalProcessItem[] | undefined) ?? [];
  const total = items.length;
  if (total === 0) return '';
  const id = `vpt-${idSafe(ctx.slotName)}`;
  // ctx.props directly, never `d` — `animation` is a LOOK property, never
  // overridable by ctx.data (see resolveAnimationClass's doc comment). This
  // section has no wrapping <section> tag (its root is the sticky-track div
  // below), so the entrance animation is applied to that root instead.
  const animationClass = resolveAnimationClass(ctx.props);

  // Matches simple CSS lengths only (e.g. "70vh", "50%", "400px") — the
  // value comes from stored CMS data, not a trusted source, and is
  // interpolated directly into a style attribute below.
  const CSS_LENGTH_RE = /^\d+(\.\d+)?(vh|vw|%|px|rem|em)$/;

  const cardsHtml = items.map((item, i) => {
    const src = String(item.coverUrl ?? '') || (item.coverAssetId ? ctx.resolveAsset(String(item.coverAssetId)) : '');
    const alt = String(item.coverAlt ?? '');
    const eyebrow = String(item.eyebrow ?? '');
    // Escape BEFORE substituting the line-break marker — escaping after
    // would also encode the literal <br> tags being inserted here,
    // turning them into visible text instead of actual line breaks.
    const heading = escapeHtml(String(item.heading ?? '')).replace(/\n/g, '<br>');
    const body = sanitizeBodyHtml(String(item.body ?? ''));
    const coverHeight = String(item.coverHeight ?? '');
    const hasValidCoverHeight = Boolean(coverHeight) && CSS_LENGTH_RE.test(coverHeight);
    // Override shrinks the CONTAINER itself (not just the img inside it),
    // with a matching --vpt-bg-exit-dist so its exit motion covers
    // exactly its own height — see the long comment on .ocms-vpt__bg
    // for why an earlier version (img shrunk, container left full height)
    // caused a real bug: the container's exit distance (100vh) no longer
    // matched its shorter visible content, so it finished exiting out of
    // sync with the timeline, leaving a transparent gap that exposed the
    // sticky wrapper's own background underneath.
    const isLastCard = i === total - 1;
    // z-index lives on the image/gap-fill/panel elements THEMSELVES, not
    // the card wrapper (which stays z-index:auto — see the long comment
    // on .ocms-vpt__card). Baseline is the same "earlier card highest"
    // descending pattern as before, spaced by 100 to leave room for the
    // override below. Within a card, bg < gapfill < panel (panel always
    // reads on top of its own image).
    const baseline = (total - i) * 100;
    let bgZ = baseline + 10;
    let gapfillZ = baseline + 15;
    let panelZ = baseline + 20;
    // Exception: the LAST card's image settles in noticeably faster and
    // later than every other card's (see --vpt-bg-settle-dist and the
    // late prevBgAppear window below), sliding up and OVER the second-
    // to-last card's image rather than emerging from beneath it — so it
    // needs a z-index ABOVE that card's image. But that card's own TEXT
    // panel must stay legible on top throughout the handoff, so the
    // last card's whole image/gap-fill/panel stack is capped just below
    // it: placed between the second-to-last card's gap-fill and its
    // panel, not above its panel too. (Only meaningful when there's a
    // second-to-last card to reference — i.e. more than one item.)
    if (isLastCard && i > 0) {
      const prevBaseline = (total - (i - 1)) * 100;
      bgZ = prevBaseline + 17;
      gapfillZ = prevBaseline + 18;
      panelZ = prevBaseline + 19;
    }

    const bgStyleDecls: string[] = [`z-index:${bgZ}`];
    if (hasValidCoverHeight) {
      bgStyleDecls.push(`bottom:auto`, `height:${coverHeight}`);
    }
    const bgStyle = ` style="${bgStyleDecls.join(';')};"`;
    // Last card's own image needs to be genuinely OUT of view (not just
    // offset a little) before its own settle window starts — the
    // default 15vh distance only nudges it down slightly, which still
    // leaves most of it visible the whole time, well before its turn.
    // Must be EXACTLY 100vh, not more: the preceding card's own image +
    // gap-fill (moving together, see gapfillAnims below) vacate the
    // viewport at a rate of coverHeight per the full window — e.g. 70vh
    // for a 70vh image, since gap-fill shares that same exit distance to
    // stay glued to the image. If this card's arrival used a BIGGER
    // distance (110vh was tried first) over that identical window, it
    // arrives systematically slower than the preceding card vacates,
    // opening a real gap between them for the first quarter of the
    // transition — exposing the sticky wrapper's bare background. 100vh
    // is the exact distance needed to always be at or ahead of a
    // same-window departure that's scaled to anything up to a full
    // card's height, with zero gap at any point (touching exactly when
    // the preceding card's own coverHeight is a full 100vh, overlapping
    // — harmlessly — whenever it's less, as it normally is).
    // Both custom properties live on the CARD, not bg's own style —
    // gap-fill reuses these same vpt-bg-exit/vpt-bg-settle keyframes for
    // its OWN exit/settle (see gapfillAnims below) and is bg's SIBLING,
    // not its descendant, so a custom property set on bg itself
    // wouldn't reach it (same inheritance gap the scrim had earlier).
    const cardStyleDecls: string[] = [];
    if (hasValidCoverHeight) {
      cardStyleDecls.push(`--vpt-bg-exit-dist:${coverHeight}`);
    }
    if (isLastCard) {
      cardStyleDecls.push(`--vpt-bg-settle-dist:100vh`);
      // Panel matches the image's OWN distance (100vh, not its usual
      // 43.75vh default) so the two travel at the identical rate — a
      // real single-rate parallax body, not two different speeds that
      // just happen to land together at the end.
      cardStyleDecls.push(`--vpt-text-settle-dist:100vh`);
      // Last card ends its settle well above a flush (0) landing —
      // there's no further card after it to hand off to, so unlike
      // every other card it's free to rest somewhere other than
      // perfectly filling the viewport. -50vh (rather than the -30vh
      // tried first) is the smallest final offset that makes this
      // card's settle rate — (100vh from) minus (this "to") over the
      // SAME time window every card's settle uses — exceed card 2's own
      // panel exit rate (130vh over that same window): 100 - (-50) =
      // 150vh > 130vh. -30vh (100 - (-30) = 130vh) only TIED that rate,
      // it never actually outran it.
      cardStyleDecls.push(`--vpt-bg-settle-final-offset:-50vh`);
      cardStyleDecls.push(`--vpt-text-settle-final-offset:-50vh`);
    }
    // Card 2's own panel (i === 1) lands well above a flush fit too —
    // by design, so its top edge ends up touching card 1's image right
    // as that image finishes exiting, instead of resting near the
    // bottom of the screen with a big gap between the two. -62vh is the
    // "to" that puts the panel's top edge exactly at card 1's image's
    // own trailing edge at 95% through the settle window, given
    // CARD2_PANEL_APPEAR_FRACTION's CURRENT value — this number is
    // coupled to that fraction and must be recomputed whenever it
    // changes (it moved from -58vh when the fraction was 0.25). Only
    // --vpt-text-settle-final-offset (panel's own, not the shared image
    // variable — accidentally used the same one at first, which silently
    // dragged card 2's own image up by 62vh too) needs changing here —
    // panel 1's own LATER exit (once card 2 hands off to card 3)
    // automatically continues from wherever this leaves it: with "add"
    // composition, exit's own "from" (still 0, untouched) sums with
    // whatever settle is currently holding, so exit's progression rides
    // on top of this baseline for free. Setting exit's "from" to match
    // too (tried first) double-counted the offset instead.
    if (i === 1) {
      cardStyleDecls.push(`--vpt-text-settle-final-offset:-62vh`);
    }
    const cardStyle = cardStyleDecls.length > 0 ? ` style="${cardStyleDecls.join(';')};"` : '';
    // Fills the gap below a shortened image. Positioned from where the
    // image ends down to the card's bottom, and animated with the SAME
    // rule as the image itself (not the panel) — see gapfillAnims in the
    // instanceCSS below — so it always stays glued to the image's own
    // moving edge instead of drifting away from it at a different rate.
    const gapFillHtml = hasValidCoverHeight
      ? `<div id="${id}-gapfill-${i}" class="ocms-vpt__gap-fill" style="top:${coverHeight};z-index:${gapfillZ};"></div>`
      : '';

    // Card 2's own panel (i === 1) is grown taller by extending its
    // BOTTOM edge only, leaving its top edge (already carefully placed
    // to touch card 1's image, see --vpt-text-settle-final-offset above)
    // exactly where it is. Growing height normally while bottom:0 stays
    // fixed pushes the TOP edge up instead (the class default anchors
    // the bottom, so adding height extends upward) — the opposite of
    // what's wanted here. Pushing "bottom" an equal amount NEGATIVE
    // (past the card's own edge) while adding that same amount to
    // height keeps the top edge's position identical (the two changes
    // cancel out there) and only extends the bottom further down. The
    // extra height starts out beyond the card's own overflow:clip
    // boundary (still invisible, same as always) — it only becomes
    // visible once the panel's translateY brings that extra region up
    // into the viewport, same as the rest of the panel. 51.5vh is the
    // extra reach needed for the bottom edge to land exactly at card
    // 3's image's own current top edge (still fully off-screen, resting
    // right at the viewport's bottom edge) at the same 95%-through-
    // settle checkpoint --vpt-text-settle-final-offset is calibrated
    // against — so both edges (top touching card 1, bottom touching
    // card 3) land at the same instant.
    const panelStyleDecls = [`z-index:${panelZ}`];
    if (i === 1) {
      panelStyleDecls.push(`bottom:-51.5vh`, `height:95.25vh`);
    }

    return `<div id="${id}-card-${i}" class="ocms-vpt__card"${cardStyle}>
    <div id="${id}-bg-${i}" class="ocms-vpt__bg"${bgStyle}>
      ${src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="${i === 0 ? 'eager' : 'lazy'}">` : ''}
    </div>
    ${gapFillHtml}
    <div id="${id}-panel-${i}" class="ocms-vpt__panel" style="${panelStyleDecls.join(';')};">
      ${eyebrow ? `<span class="ocms-vpt__eyebrow">${escapeHtml(eyebrow)}</span>` : ''}
      ${heading ? `<h2 class="ocms-vpt__heading">${heading}</h2>` : ''}
      ${body ? `<div class="ocms-vpt__body">${body}</div>` : ''}
    </div>
  </div>`;
  }).join('\n  ');

  // Named timeline on the track: "contain" gives each card an equal
  // [i/total, (i+1)/total] slot of the scroll range. Card i's image+panel
  // EXIT plays during its own slot. Card i+1's image+panel SETTLE plays
  // during card i's slot (the SAME range, not its own) — so the two
  // motions overlap in time.
  //
  // The panel (one unified band — background and text together) moves
  // independently of the image: its own keyframes (vpt-text-exit/settle),
  // held in place for the first TEXT_HOLD_FRACTION of the slot (the
  // panel just sits there, fully visible/off-screen, since fill-mode:both
  // keeps it at the "from" keyframe value until the range starts), then
  // plays out quickly over the remaining TEXT_FAST_FRACTION-TEXT_HOLD_
  // FRACTION portion. Net effect: the panel stays fully readable much
  // longer into its own card's turn before disappearing, instead of
  // starting to exit the instant the card's slot begins. Both exit and
  // settle get the same hold so the outgoing and incoming panels
  // transition during the same later stretch of the slot, rather than
  // the incoming one arriving early and sitting there while the outgoing
  // one still lingers on screen. The gap-fill (coverHeight items only —
  // the selector just matches nothing otherwise) shares the panel's
  // rule, not the image's, so it can't be left exposed after the panel
  // has already exited.
  // Exit and settle timing are separate knobs, not shared: exit controls
  // when the outgoing panel STARTS leaving (TEXT_HOLD_FRACTION) and
  // finishes (TEXT_FAST_FRACTION); settle controls when the incoming
  // panel's top edge FIRST APPEARS (SETTLE_APPEAR_FRACTION, paired with
  // vpt-text-settle's 43.75vh "from" offset above) and when it's fully
  // arrived (TEXT_FAST_FRACTION, shared — both finish at the same point
  // the card's own turn ends).
  // Slots are sized per HANDOFF (total - 1), not per card. Only cards
  // before the last one ever get an "own exit" pushed (guarded by
  // `i < total - 1` below) — the last card only ever settles in, then
  // just sits there; nothing animates during what would have been ITS
  // "own slot". Sizing slots per-card (100/total) left that whole final
  // slot completely dead — a full extra screen-height of scrolling with
  // nothing happening once the last card arrives, which reads as the
  // section being stuck. Track height (below) is sized to match.
  const handoffs = Math.max(total - 1, 1);
  const step = 100 / handoffs;
  const TEXT_HOLD_FRACTION = 0;
  const TEXT_FAST_FRACTION = 1.0;
  const SETTLE_APPEAR_FRACTION = 0.5;
  // Card 2's own panel specifically (i === 1) first appears later than
  // most cards' default (0.25 and 0.85 were both tried and walked back
  // before this) — its large travel distance (see --vpt-settle-final-
  // offset below) means it covers real ground fast even with less time,
  // so it doesn't need the early start every other card's panel gets.
  const CARD2_PANEL_APPEAR_FRACTION = 0.5;
  const instanceCSS = [
    `#${id}-track{view-timeline-name:--${id};view-timeline-axis:block;}`,
    ...items.map((_, i) => {
      const ownStart = (i * step + (step * TEXT_HOLD_FRACTION)).toFixed(2);
      const ownEnd = ((i + 1) * step).toFixed(2);
      const ownTextStart = ownStart;
      const ownTextEnd = (i * step + (step * TEXT_FAST_FRACTION)).toFixed(2);
      // Middle cards need BOTH an exit (i < total-1) AND a settle
      // (i > 0) animation on the same elements. A second, separate
      // `animation:` declaration on the same selector doesn't layer on
      // top of the first — it fully replaces it, since they're the same
      // CSS property at equal specificity. Collecting every applicable
      // animation into one comma-separated `animation:`/`animation-
      // timeline:`/`animation-range:` triple per target is required so
      // they all actually apply simultaneously instead of the last one
      // silently winning.
      const bgAnims: string[] = [];
      const bgTimelines: string[] = [];
      const bgRanges: string[] = [];
      const bgCompositions: string[] = [];
      const panelAnims: string[] = [];
      const panelTimelines: string[] = [];
      const panelRanges: string[] = [];
      const panelCompositions: string[] = [];
      // Gap-fill (coverHeight items only) gets its OWN rule, separate
      // from panel's — its EXIT still matches panel's (so it can't
      // outlive the panel's own exit and linger exposed, see the long
      // comment on .ocms-vpt__gap-fill), but its SETTLE matches the
      // IMAGE's timing instead, not panel's delayed SETTLE_APPEAR_
      // FRACTION. Gap-fill's whole job is plugging the region the image
      // itself doesn't cover — if it waited for panel's delayed appear
      // point, there'd be a stretch where the image has already mostly
      // arrived (a small settle distance, quick to look "there") but the
      // strip below it hasn't been plugged yet, exposing the sticky
      // wrapper's own bare background underneath.
      const gapfillAnims: string[] = [];
      const gapfillTimelines: string[] = [];
      const gapfillRanges: string[] = [];
      const gapfillCompositions: string[] = [];

      // Every middle card (0 < i < total-1) gets BOTH an exit and a
      // settle animation on the SAME bg/panel element — one for its own
      // outgoing turn, one for its incoming turn the slot before. Default
      // animation-composition is "replace": with multiple animations on
      // the same property, the LAST-listed one always wins outright, even
      // while merely holding its own fill-mode edge value, not just while
      // actively progressing. That silently froze every middle card's
      // exit entirely — settle (listed second) held its "to" value (0)
      // forever after its own range ended, permanently overriding exit's
      // progressing value for the rest of the scroll. "add" composition
      // makes them sum instead — safe because every keyframe here holds
      // exactly 0 on the side of its range where it isn't active (each
      // exit's "from" and each settle's "to" is 0), so summing just
      // passes through whichever one actually has a nonzero value at any
      // given point.
      if (i < total - 1) {
        bgAnims.push('vpt-bg-exit linear both');
        bgTimelines.push(`--${id}`);
        bgRanges.push(`contain ${ownStart}% contain ${ownEnd}%`);
        bgCompositions.push('add');
        panelAnims.push('vpt-text-exit linear both');
        panelTimelines.push(`--${id}`);
        panelRanges.push(`contain ${ownTextStart}% contain ${ownTextEnd}%`);
        panelCompositions.push('add');
        // Gap-fill's exit uses the IMAGE's own rule (vpt-bg-exit, ownStart-
        // ownEnd), not panel's — panel exits at its own faster,
        // independent rate (vpt-text-exit) and clears out well before
        // the image (whose exit distance is scaled to match its own
        // coverHeight, not panel's larger travel distance) finishes
        // leaving. Gap-fill's whole job is plugging the region the image
        // itself doesn't cover; if it left at panel's faster rate, it
        // would clear out before the image is actually gone, exposing
        // the sticky wrapper's own bare background in the widening gap
        // between the image's current (still leaving) edge and wherever
        // the next card hasn't arrived yet.
        gapfillAnims.push('vpt-bg-exit linear both');
        gapfillTimelines.push(`--${id}`);
        gapfillRanges.push(`contain ${ownStart}% contain ${ownEnd}%`);
        gapfillCompositions.push('add');
      }
      if (i > 0) {
        // This card's image+panel settle during the PRECEDING card's slot
        // [i-1, i] — the same range as that card's exit — so they overlap
        // in time instead of playing sequentially. Gap-fill's settle uses
        // this SAME range (matching the image), not panel's delayed
        // prevTextAppear — see the comment on gapfillAnims above.
        const prevStart = ((i - 1) * step).toFixed(2);
        const prevEnd = (i * step).toFixed(2);
        const textAppearFraction = i === 1 ? CARD2_PANEL_APPEAR_FRACTION : SETTLE_APPEAR_FRACTION;
        const prevTextAppear = ((i - 1) * step + (step * textAppearFraction)).toFixed(2);
        const prevTextEnd = ((i - 1) * step + (step * TEXT_FAST_FRACTION)).toFixed(2);
        bgAnims.push('vpt-bg-settle linear both');
        bgTimelines.push(`--${id}`);
        bgRanges.push(`contain ${prevStart}% contain ${prevEnd}%`);
        bgCompositions.push('add');
        panelAnims.push('vpt-text-settle linear both');
        panelTimelines.push(`--${id}`);
        panelRanges.push(`contain ${prevTextAppear}% contain ${prevTextEnd}%`);
        panelCompositions.push('add');
        gapfillAnims.push('vpt-bg-settle linear both');
        gapfillTimelines.push(`--${id}`);
        gapfillRanges.push(`contain ${prevStart}% contain ${prevEnd}%`);
        gapfillCompositions.push('add');
      }
      if (i === 0) {
        // See the long comment on @keyframes vpt-panel-catchup — this
        // runs during the track's own "entry" phase, which precedes
        // (never overlaps with) the "contain"-phase exit above. Same
        // "add" reasoning as the middle-card exit/settle pairing above.
        // Gap-fill gets the identical entry-phase motion too — it's
        // already visible at rest right alongside panel-0 (no settle to
        // wait for, being the first card), so if only panel moved during
        // this phase, gap-fill would drift out of alignment with it for
        // the whole entrance.
        panelAnims.push('vpt-panel-catchup linear both');
        panelTimelines.push(`--${id}`);
        panelRanges.push('entry 0% entry 100%');
        panelCompositions.push('add');
        gapfillAnims.push('vpt-panel-catchup linear both');
        gapfillTimelines.push(`--${id}`);
        gapfillRanges.push('entry 0% entry 100%');
        gapfillCompositions.push('add');
      }
      const rules: string[] = [];
      if (bgAnims.length > 0) {
        rules.push(`#${id}-bg-${i}{animation:${bgAnims.join(',')};animation-timeline:${bgTimelines.join(',')};animation-range:${bgRanges.join(',')};animation-composition:${bgCompositions.join(',')};}`);
      }
      if (panelAnims.length > 0) {
        rules.push(`#${id}-panel-${i}{animation:${panelAnims.join(',')};animation-timeline:${panelTimelines.join(',')};animation-range:${panelRanges.join(',')};animation-composition:${panelCompositions.join(',')};}`);
      }
      if (gapfillAnims.length > 0) {
        rules.push(`#${id}-gapfill-${i}{animation:${gapfillAnims.join(',')};animation-timeline:${gapfillTimelines.join(',')};animation-range:${gapfillRanges.join(',')};animation-composition:${gapfillCompositions.join(',')};}`);
      }
      return rules.join('');
    }),
  ].join('');

  return `<div id="${id}-track" class="${animationClass.trim()}" style="height:calc(${handoffs} * 100vh);position:relative;">
  <style>${instanceCSS}</style>
  <div id="${id}-sticky" class="ocms-vpt__sticky">
    ${cardsHtml}
  </div>
</div>`;
}

registerSection(
  {
    id: 'vertical-process-track',
    name: 'Vertical Process Track',
    description: 'Dark sticky section: N full-bleed cards stacked with descending z-index. Each card\'s image and its full-width charcoal text band exit/settle independently, at different rates from each other and from the adjacent card — layered parallax depth, not one rigid motion.',
    category: 'visual',
    expectedDataSource: 'static',
    requiredProps: ['items'],
    optionalProps: ['animation'],
  },
  renderVerticalProcessTrack,
  verticalProcessTrackCSS,
);

// ===========================================
// PHOTO SPLIT REVEAL
// ===========================================
// Two full-height photos: start overlapping near center, animate apart
// to flush 50%/50% halves as the user scrolls past
// (choreography in ./photo-split-reveal/choreography.ts, css.ts). Same
// view-timeline technique as showroom-banner (feature-sections.ts) uses
// for its own scale-up media + column-spread reveal, applied here to
// two full-bleed image panels instead of text columns — built by
// request, reusing that existing mechanism rather than inventing a new
// one (2026-09-19, Max: "we kind of have the mechanics of this already
// w/ this section, so try to build on what we already have"). An
// ORIGINAL design, not a reference design recreation — belongs in this file
// (custom-sections.ts), not feature-sections.ts, per this file's own
// stated purpose above; also keeps it out of the reference completion
// gate (the reference completion test), which requires forensic screenshots
// against a REAL external reference site that doesn't exist for an
// original design.
//
// NOT scroll-pinned (changed 2026-09-23, Max: "don't make it sticky. i
// want the user to be able to continually scroll") — an earlier version
// of this section used a position:sticky inner wrapper inside a
// 220vh-tall outer section, freezing the photos in place at 100vh of
// viewport-filling dwell while the reveal animation played, then
// holding them pinned/static for the remaining scroll distance before
// releasing. That pin is now removed entirely: the section is a single,
// natural 100vh/100svh band with NO extra scroll runway, so the page
// never stalls on it — the reveal plays once, continuously, as the
// section's own view-timeline entry phase tracks its natural scroll
// position, and the section then simply scrolls up and off like any
// other section immediately afterward. The `entry 0% entry 100%`
// primaryRange (photo-split-reveal/choreography.ts) still applies
// unchanged: CSS view-timeline progress is computed from the SUBJECT
// element's own scroll intersection with the viewport, never from
// position:sticky — sticky was purely a visual freeze layered on top,
// not something the animation timeline itself depended on. Since the
// subject's own height (100vh) now equals the viewport height, entry's
// length (spec-defined as min(subjectHeight, viewportHeight)) is still
// exactly 100vh, so the reveal's start/end points are unchanged; only
// the pin/freeze/dwell behavior is gone.
//
// GEOMETRY, redesigned 2026-09-19 after Max watched the built effect
// live and gave direct feedback: an EARLIER version of this section
// pinned each panel's OUTER edge to the section's own edge for the
// entire animation (only the inner edge/width moved) — so the panels
// had "already reached the edge" from the very first scroll frame, and
// scrolling only moved the midpoint between them. Max's own words: "I
// actually wanted the two images to move from the center to the edge.
// But i don't want them to be 100% overlapped, maybe only 50%
// overlapped at the start." This is the OPPOSITE starting geometry from
// the pinned-edge version — now rebuilt around
// computePhotoSplitStartGeometry() (photo-split-reveal/choreography.ts,
// full derivation there): each panel is a FIXED 50% of the section's
// width for the entire animation (never animated); only horizontal
// POSITION animates, via `transform: translateX(...)`, from a centered,
// overlapping starting position (the two panels overlap by exactly
// `overlapPercent` of a single panel's own width, as a pair centered on
// the section's own middle) out to `translateX(0)` — each panel flush
// against its own base edge — at rest. This deliberately exposes the
// section's own background at both outer edges while scrolling (the
// point of the requested "move from center to edge" effect), narrowing
// to exactly 0 by the end of the animation, so the "100% of the
// width/height on completion of the scroll" requirement from the
// original request is still exactly met — only the STARTING geometry
// and the direction of travel changed.
const photoSplitRevealCSS = `
.ocms-photo-split {
  height: 100vh; height: 100svh;
  position: relative;
  /* Cream, matching most other sections (--feature-grey/charcoal is the
     minority dark-section treatment, not this section's own default) —
     changed 2026-09-19 per Max's direct request. Visible only in the
     margins the reveal animation briefly exposes at the outer edges
     while scrolling (see choreography.ts), and as a fallback if a photo
     source is missing. */
  background: var(--feature-cream, rgb(243,240,236));
  /* overflow: clip lives HERE, on the section root, not on .inner —
     corrected 2026-09-19 (WorldClass review, Architecture) after an
     earlier version of this comment claimed overflow:clip on .inner
     itself protected against the entrance-animation's transform
     bleeding past the section's edge. That claim was wrong: overflow
     only clips an element's OWN descendants relative to ITS OWN box —
     it does nothing to constrain the element itself from rendering
     outside its PARENT's box when the element is transformed. The
     entrance-animation class (optionalProps includes 'animation';
     'slide-left'/'slide-right' apply a real 60px horizontal transform
     during the section's entry window, critical-css.ts, via
     animation-timeline: view() — unnamed, not this section's own named
     --photo-split timeline) is applied directly to .inner ITSELF, so
     the ancestor that actually needs to clip a transformed .inner is
     .inner's PARENT — this section root (formerly a separate .sticky
     wrapper, removed 2026-09-23 along with position:sticky itself —
     see this section's own header comment — but the same clipping
     responsibility carries over onto whatever .inner's real parent is)
     — not .inner. clip (never hidden — see hero.ts's .ocms-hero
     comment for why, and this codebase's own established lesson that
     ancestor overflow:hidden/scroll/auto can silently redirect an
     UNNAMED view()-timeline's own source, while clip does not) costs
     nothing while inactive and closes this for free. The photo-reveal
     animation itself (computePhotoSplitStartGeometry, below) never
     independently needs this — its own translateX values only ever
     move each panel INWARD from its resting edge, never past the
     section's own bounds — only the optional entrance-animation prop
     does. */
  overflow: clip;
}
/* Entrance-animation target, NOT the section root itself — matches
   showroom-banner's own convention (feature-sections.ts,
   .ocms-showroom__content is a plain, non-positioned child of
   .ocms-showroom__sticky, never .sticky itself) even though this
   section is no longer sticky-pinned: keeps a scroll-timed entrance
   animation off the same element that's independently choreographed by
   this section's own generated CSS below — an untested combination
   this codebase has no other precedent for, avoided rather than
   assumed safe. */
.ocms-photo-split__inner {
  position: relative;
  width: 100%; height: 100%;
}
.ocms-photo-split__photo {
  position: absolute; top: 0;
  width: ${PHOTO_SPLIT_PANEL_WIDTH_PERCENT}%; height: 100%;
}
.ocms-photo-split__photo--left { left: 0; }
.ocms-photo-split__photo--right { right: 0; }
.ocms-photo-split__photo img {
  width: 100%; height: 100%;
  display: block; object-fit: cover;
}
/* object-position anchored toward each panel's own outer edge (left
   panel: left center, right panel: right center), not the default
   centered crop — purely a framing choice now, not a de-zoom
   mitigation. Under the current translateX-only technique, each
   panel's own WIDTH never animates (fixed at 50%, see
   PHOTO_SPLIT_PANEL_WIDTH_PERCENT in choreography.ts), so object-fit:
   cover's crop is a single, constant computation — it never
   recalculates mid-animation, and the photo simply translates with its
   parent panel at every frame. Anchoring toward the resting outer edge
   is kept as a deliberate framing choice (favors whichever part of the
   photo will be facing outward once the panels reach their final,
   flush position) rather than for any animation-safety reason. */
.ocms-photo-split__photo--left img { object-position: left center; }
.ocms-photo-split__photo--right img { object-position: right center; }
/* Per-card text, redesigned 2026-09-19 (Max, live feedback): "instead
   of the text in the middle, i want text fixed to the cards so they
   reveal themselves when the cards are revealed. Let's make one left
   justified and the other right justified." Replaces the prior single,
   section-centered text block (one shared eyebrow/heading/details/CTA
   set straddling the seam between the two photos, plus a seam-anchored
   scrim) with TWO fully independent text blocks, one per photo — Max's
   own explicit choice (via AskUserQuestion) over splitting/reusing the
   old shared field set: "fully independent per-side fields".
   Each block (.card-content) is a SIBLING of BOTH .photo divs (a direct
   child of .inner, see the render function below) — NOT a DOM child of
   its own .photo panel, corrected 2026-09-19 (WorldClass review,
   Architecture, sev7) after an earlier version made it a descendant,
   reasoning it would "inherit the panel's own transform automatically."
   True for motion, but that inheritance also comes with an unwanted
   side effect: per the CSS Transforms spec, any element with a
   non-'none' computed transform establishes its OWN stacking context,
   regardless of position/z-index — and since this section's own
   animation-fill-mode:both keeps a real transform value applied to
   .photo at all times (the animation's own 'from'/'to' keyframe
   values, never literally 'none'), each .photo permanently isolates
   its own stacking context. A card-content DESCENDANT of .photo would
   have its z-index:2 compared only WITHIN that one panel's own
   isolated context (against that panel's own img/scrim) — never
   against the OTHER panel — so cross-panel paint order fell back to
   plain DOM order between the two .photo elements, letting whichever
   photo paints later (by DOM order) visually cover the OTHER panel's
   own text during their real, substantial (overlapPercent-sized)
   overlap window. Making card-content a SIBLING instead — with its own
   copy of the exact same translateX animation as its corresponding
   photo (see photo-split-reveal/css.ts, which now targets both
   selectors together in one rule) — keeps it moving in perfect
   lockstep while placing it OUTSIDE that transform-isolated context:
   its explicit z-index:2 is now compared directly against BOTH .photo
   elements (each z-index:auto) at the shared .inner stacking context,
   where an explicit positive z-index always wins over auto-tier
   siblings regardless of what those siblings internally do — this is
   the real guarantee the removed, incorrect version of this comment
   only claimed.
   Since card-content is no longer bounded by nesting inside a 50%-wide
   .photo, it needs its OWN explicit width:50% + left:0/right:0 (mirrors
   .photo--left/--right's own static base position exactly) rather than
   inset:0 — its independently-applied animation still lands it at the
   identical visual position/size as its own photo at every frame.
   Left card's text is left-justified (align-items:flex-start,
   text-align:left); right card's is right-justified (mirror image).
   Anchoring each block toward its OWN panel's OUTER edge is more than
   what "left/right justified" literally requires — it's deliberate:
   the outer portion of each panel is the part LEAST affected by the
   other panel's overlap during the reveal (the two panels overlap near
   the CENTER/seam by construction — computePhotoSplitStartGeometry —
   so text anchored at the outer edge stays clear of that overlap for
   the whole animation, not just at rest) — this was ALREADY true
   geometrically before the sibling fix above, and remains an
   independent, additional safety margin on top of it, not a
   replacement for it (a sufficiently long, unwrapped heading could
   still reach toward the overlap zone; the sibling-stacking-context fix
   is what actually guarantees it stays visible even then).
   The per-panel scrim (below) is RE-ANCHORED to match: darkest at each
   panel's OWN OUTER edge now (where the text actually sits), fading
   toward the inner/seam edge — the reverse of the prior center-text
   version, which needed the opposite (darkest at the seam). Each side
   is gated independently (a --has-content modifier added to that
   SAME .photo--left/--right element, not a section-level ancestor —
   see below): a photo with no text of its own is never darkened,
   regardless of whether the OTHER photo has text.
   pointer-events: none on the content wrapper itself (a flex box that
   would otherwise capture pointer events across its own empty space,
   foreclosing any future interactive element on the photo underneath)
   — pointer-events: auto is re-enabled ONLY on the actual CTA link. */
.ocms-photo-split__card-content {
  position: absolute; top: 0; width: ${PHOTO_SPLIT_PANEL_WIDTH_PERCENT}%; height: 100%; z-index: 2;
  display: flex; flex-direction: column; justify-content: center;
  padding: 32px;
  color: #fff;
  pointer-events: none;
}
.ocms-photo-split__card-content--left {
  left: 0;
  align-items: flex-start;
  text-align: left;
}
.ocms-photo-split__card-content--right {
  right: 0;
  align-items: flex-end;
  text-align: right;
}
.ocms-photo-split__btn a { pointer-events: auto; }
.ocms-photo-split__eyebrow {
  color: rgba(255,255,255,0.75);
}
/* The shared .ocms-feature-eyebrow class (feature-sections.ts) always
   paints its decorative dot on the LEFT of the text (a fixed
   margin-right on its own ::before) — correct by default for the left
   card, but wrong for the right card's own right-justified text, where
   the dot should mirror onto the trailing (right) side. Flipped only
   for the right card, not a change to the shared base class itself. */
.ocms-photo-split__card-content--right .ocms-feature-eyebrow {
  flex-direction: row-reverse;
}
.ocms-photo-split__card-content--right .ocms-feature-eyebrow::before {
  margin-right: 0;
  margin-left: 1.2rem;
}
/* Self-contained — deliberately does NOT rely on the shared
   .ocms-feature-heading class from feature-sections.ts (font-weight,
   line-height duplicated here on purpose). Corrected 2026-09-19
   (WorldClass cycle-2 review, Architecture): showroom-banner's own
   heading override is safe relying on that shared class only because
   showroom-banner and .ocms-feature-heading's base rule live in the SAME
   concatenated CSS string (feature-sections.ts), so showroom's override
   always sources after the base rule regardless of page composition.
   This section's CSS is a separate, disjoint module (custom-sections.ts)
   — if a real page placed this section before any reference design section
   in its section list, the two rules' equal specificity (0,1,0 each)
   would let source order flip and the shared base rule would silently
   win, changing this heading's font-size/letter-spacing. Being fully
   self-contained removes the dependency (and the class) entirely rather
   than trying to out-order a page composition this file can't control.
   No explicit max-width anymore (removed 2026-09-19 along with the
   per-card redesign) — each heading now lives inside a half-width
   photo panel (50%, see PHOTO_SPLIT_PANEL_WIDTH_PERCENT), a tighter,
   real constraint a leftover section-scale max-width added nothing
   over. */
.ocms-photo-split__heading {
  font-size: clamp(28px, 3.2vw, 48px); font-weight: 400;
  line-height: 1.05; letter-spacing: -0.02em;
  margin: 16px 0;
  white-space: pre-line;
}
.ocms-photo-split__details-label {
  font-size: 10.8px; font-weight: 500;
  text-transform: uppercase; letter-spacing: 0.08em;
  margin-bottom: 4px;
}
.ocms-photo-split__details {
  font-size: 14.4px; font-weight: 400;
  color: rgba(255,255,255,0.8);
  margin: 0 0 24px;
}
.ocms-photo-split__btn .ocms-feature-btn {
  background: linear-gradient(rgba(255,255,255,0.15), rgba(255,255,255,0.2));
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  border: none; color: #fff;
}
.ocms-photo-split__btn .ocms-feature-btn:hover {
  background: rgba(255,255,255,0.3);
  color: #fff;
}
/* Two fully separate rules per side (not a combined selector list) —
   this file's own regex-based tests extract a selector's declaration
   block via a match-then-brace pattern that cannot reliably distinguish
   "the last selector in a comma-list, directly followed by {" from
   "that same selector on its own" — a real ambiguity that broke tests
   when first attempted on this exact pair of rules (see git history on
   the scrim-scoping fix). Kept fully separate to avoid that class of
   test fragility, at the cost of a few duplicated declaration lines. */
.ocms-photo-split__photo--left.ocms-photo-split__photo--has-content::after {
  content: '';
  position: absolute; inset: 0;
  pointer-events: none;
  z-index: 1;
  background: linear-gradient(to right, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.15) 70%);
}
.ocms-photo-split__photo--right.ocms-photo-split__photo--has-content::after {
  content: '';
  position: absolute; inset: 0;
  pointer-events: none;
  z-index: 1;
  background: linear-gradient(to left, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.15) 70%);
}
/* Choreography: view-timeline + translateX keyframes generated from
   spec. Tunable parameters in photo-split-reveal/choreography.ts. */
${generatePhotoSplitCSS(PHOTO_SPLIT_CHOREOGRAPHY)}
@media (max-width: 600px) {
  /* Mobile: stack vertically, full width each, no scroll-reveal
     animation (side-by-side halves would be too narrow to read on a
     phone-width viewport, and there's no scroll-driven "reveal" left
     to show once each photo is already full width).
     card-content DOES need real mobile-specific handling — corrected
     2026-09-19 (WorldClass review, Vibes, sev8) after an earlier
     version of this comment claimed none was needed, reasoning
     card-content "lives inside its own single .photo." That was already
     stale by the time it was written: the sev7 stacking-context fix
     (custom-sections.ts's own .ocms-photo-split__card-content doc
     comment, above) made card-content a SIBLING of .photo, not a DOM
     child of it — so on mobile, its unconditional position:absolute;
     top:0 resolves against .inner (its real containing block), not any
     one specific photo. Since BOTH card-content--left and
     card-content--right share that same top:0 anchor, they'd both land
     at the very top of the stacked column — directly over the FIRST
     (left) photo only, with card-content--right's text nowhere near
     the actual right photo stacked below it. This is the exact class of
     bug (position:absolute landing text in the wrong place once .inner
     becomes a stacked flex column) this section's own git history
     already fixed once, for the single shared .content block that
     predated this per-card redesign — the fix here is the same
     technique, reapplied per side: take card-content OUT of
     position:absolute entirely (so it participates in .inner's normal
     flex-column flow, landing as its own real item immediately after
     its own photo — DOM order is photo-left, card-content-left,
     photo-right, card-content-right, so this lands each card exactly
     where it belongs) and give it its own solid background instead of
     relying on the (also now-mobile-inactive, see below) scrim.
     Text/button colors flip to match, for the same reason this
     section's very first mobile fix needed it: white text (correct on
     desktop, where content is layered over a photo behind a dark
     scrim) would be near-illegible against the new solid cream
     background. Values match this codebase's own standard "light
     section" text/button treatment (.ocms-feature-btn's base rule,
     feature-sections.ts) rather than inventing new ones.
     animation: none is ALSO now needed on card-content directly, not
     just .photo — a second real gap the same stale comment masked
     (WorldClass review, Vibes, sev6-7): now that card-content doesn't
     inherit .photo's reset via DOM nesting either, its own copy of the
     scroll-driven animation (see photo-split-reveal/css.ts — the same
     rule that makes it move in lockstep with its photo on desktop)
     would otherwise keep trying to run on mobile even though its own
     photo's identical animation is explicitly reset below.
     The per-photo ::after scrim is disabled again here too (display:
     none) for the same reason it originally was, before this section's
     redesign: once card-content is back to being its own in-flow block
     rather than an overlay, there is nothing left for the scrim to
     support — it would just needlessly darken the photo underneath. */
  .ocms-photo-split { height: auto; }
  .ocms-photo-split__inner {
    display: flex; flex-direction: column; height: auto;
  }
  .ocms-photo-split__photo {
    position: relative; width: 100%; height: 50vh;
    animation: none;
  }
  .ocms-photo-split__photo--left.ocms-photo-split__photo--has-content::after {
    display: none;
  }
  .ocms-photo-split__photo--right.ocms-photo-split__photo--has-content::after {
    display: none;
  }
  .ocms-photo-split__card-content {
    position: relative; top: auto; left: auto; right: auto;
    width: 100%; height: auto; z-index: auto;
    animation: none;
    padding: 40px 24px;
    background: var(--feature-cream, rgb(243,240,236));
    color: var(--feature-grey, rgb(33,35,37));
  }
  /* z-index: auto above is a deliberate, explicit no-op — the base
     rule's z-index:2 exists to out-rank BOTH .photo elements at the
     shared .inner stacking context (see the sev7 stacking-context fix,
     above); on mobile the two photos stack normally instead of
     overlapping, so there's nothing left to out-rank. Reset here rather
     than silently left in place, so a future reader never has to
     wonder whether it was considered — it was, and it's genuinely
     inert either way.
     align-items/text-align are DELIBERATELY left untouched here —
     corrected 2026-09-19 (WorldClass round-3 review, Vibes, sev5-6)
     after the mobile block went through TWO real property-reset passes
     (position/animation/background/color, then this z-index note)
     without this one ever being explicitly decided either way, an
     undisclosed byproduct rather than a choice. The .card-content--left/
     --right modifier rules (above) set flex-start/left and flex-end/
     right respectively for the SIDE-BY-SIDE desktop layout; on mobile,
     where cards stack full-width instead, that distinction is no longer
     spatially motivated the same way — but Max's own original request
     ("Let's make one left justified and the other right justified")
     named no viewport exception, so keeping each side's own
     justification (rather than resetting both to one shared alignment)
     is the more faithful reading, not an oversight. Explicitly
     confirmed, not just left alone by default: see the dedicated mobile
     alignment test in photo-split-reveal.test.ts. */
  .ocms-photo-split__eyebrow { color: rgba(33,35,37,0.75); }
  .ocms-photo-split__details { color: rgba(33,35,37,0.8); }
  .ocms-photo-split__btn .ocms-feature-btn {
    background: transparent;
    border: 1px solid var(--feature-grey, rgb(33,35,37));
    color: var(--feature-grey, rgb(33,35,37));
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
  .ocms-photo-split__btn .ocms-feature-btn:hover {
    background: var(--feature-grey, rgb(33,35,37));
    color: var(--feature-cream, rgb(243,240,236));
  }
}
`;

function renderPhotoSplitReveal(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const leftImageUrl = d.leftImageUrl ? String(d.leftImageUrl) : '';
  const leftImageAssetId = d.leftImageAssetId ? String(d.leftImageAssetId) : '';
  const leftSrc = leftImageUrl || (leftImageAssetId ? ctx.resolveAsset(leftImageAssetId) : '');
  const leftAlt = d.leftAlt ? String(d.leftAlt) : '';
  const rightImageUrl = d.rightImageUrl ? String(d.rightImageUrl) : '';
  const rightImageAssetId = d.rightImageAssetId ? String(d.rightImageAssetId) : '';
  const rightSrc = rightImageUrl || (rightImageAssetId ? ctx.resolveAsset(rightImageAssetId) : '');
  const rightAlt = d.rightAlt ? String(d.rightAlt) : '';
  // Per-card text, redesigned 2026-09-19 (Max: "instead of the text in
  // the middle, i want text fixed to the cards... Let's make one left
  // justified and the other right justified") — fully independent
  // eyebrow/heading/details/detailsLabel/ctaText/ctaUrl per SIDE, Max's
  // own explicit choice (AskUserQuestion) over splitting/reusing the
  // old single shared set. See the CSS's own doc comment
  // (.ocms-photo-split__card-content, above) for the full design
  // rationale — why each block is a sibling of its own photo panel
  // (not a DOM child of it), why outer-edge anchoring, why the scrim
  // re-anchors to match.
  const leftEyebrow = d.leftEyebrow ? String(d.leftEyebrow) : '';
  const leftHeading = d.leftHeading ? String(d.leftHeading) : '';
  const leftDetails = d.leftDetails ? String(d.leftDetails) : '';
  const leftDetailsLabel = d.leftDetailsLabel ? String(d.leftDetailsLabel) : '';
  const leftCtaText = d.leftCtaText ? String(d.leftCtaText) : '';
  const leftCtaUrl = d.leftCtaUrl ? String(d.leftCtaUrl) : '#';
  // Includes detailsLabel, not just eyebrow/heading/details/ctaText —
  // same reasoning this section has used since its very first text
  // fields: a lone detailsLabel (e.g. "Location" entered before
  // "details") is real, legitimate content and must not be silently
  // dropped. ctaUrl deliberately excluded — the CTA block itself is
  // gated on ctaText alone, so a bare ctaUrl renders nothing either way.
  const hasLeftContent = Boolean(leftEyebrow || leftHeading || leftDetails || leftDetailsLabel || leftCtaText);
  const rightEyebrow = d.rightEyebrow ? String(d.rightEyebrow) : '';
  const rightHeading = d.rightHeading ? String(d.rightHeading) : '';
  const rightDetails = d.rightDetails ? String(d.rightDetails) : '';
  const rightDetailsLabel = d.rightDetailsLabel ? String(d.rightDetailsLabel) : '';
  const rightCtaText = d.rightCtaText ? String(d.rightCtaText) : '';
  const rightCtaUrl = d.rightCtaUrl ? String(d.rightCtaUrl) : '#';
  const hasRightContent = Boolean(rightEyebrow || rightHeading || rightDetails || rightDetailsLabel || rightCtaText);
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. Applied to __inner (a plain, non-positioned
  // direct child of the section root, matching showroom-banner's own
  // precedent of never applying an entrance class to the element that
  // also carries this section's own independent choreography) — not to
  // the section root itself, which is what needs to clip a transformed
  // __inner (see this section's own CSS header comment).
  const animationClass = resolveAnimationClass(ctx.props);

  // Each side's card-content is a real DOM SIBLING of BOTH photo panels
  // (a direct child of __inner) — corrected 2026-09-19 (WorldClass
  // review, Architecture, sev7): the CSS's own doc comment
  // (.ocms-photo-split__card-content, above) has the full stacking-
  // context reasoning for why. card-content-left is rendered
  // immediately after photo--left (and before photo--right), and
  // card-content-right immediately after photo--right — natural
  // sequential DOM/reading order pairing each card's text with its own
  // photo, with no reorder trick needed despite no longer being a
  // literal DOM child of it (the prior centered-text version's own
  // WCAG 1.3.2 concern doesn't apply here regardless: each photo's own
  // text simply follows that same photo in the DOM, never spanning or
  // reordered relative to the OTHER photo).
  return `<section class="ocms-photo-split">
  <div class="ocms-photo-split__inner${animationClass}">
    <div class="ocms-photo-split__photo ocms-photo-split__photo--left${hasLeftContent ? ' ocms-photo-split__photo--has-content' : ''}">
      ${leftSrc ? `<img src="${escapeHtml(leftSrc)}" alt="${escapeHtml(leftAlt)}" loading="lazy" />` : ''}
    </div>
    ${hasLeftContent ? `<div class="ocms-photo-split__card-content ocms-photo-split__card-content--left">
      ${leftEyebrow ? `<div class="ocms-feature-eyebrow ocms-photo-split__eyebrow">${escapeHtml(leftEyebrow)}</div>` : ''}
      ${leftHeading ? `<div class="ocms-photo-split__heading">${escapeHtml(leftHeading)}</div>` : ''}
      ${leftDetailsLabel ? `<div class="ocms-photo-split__details-label">${escapeHtml(leftDetailsLabel)}</div>` : ''}
      ${leftDetails ? `<p class="ocms-photo-split__details">${escapeHtml(leftDetails)}</p>` : ''}
      ${leftCtaText ? `<div class="ocms-photo-split__btn"><a href="${escapeHtml(safeHref(leftCtaUrl))}" class="ocms-feature-btn">${escapeHtml(leftCtaText)}</a></div>` : ''}
    </div>` : ''}
    <div class="ocms-photo-split__photo ocms-photo-split__photo--right${hasRightContent ? ' ocms-photo-split__photo--has-content' : ''}">
      ${rightSrc ? `<img src="${escapeHtml(rightSrc)}" alt="${escapeHtml(rightAlt)}" loading="lazy" />` : ''}
    </div>
    ${hasRightContent ? `<div class="ocms-photo-split__card-content ocms-photo-split__card-content--right">
      ${rightEyebrow ? `<div class="ocms-feature-eyebrow ocms-photo-split__eyebrow">${escapeHtml(rightEyebrow)}</div>` : ''}
      ${rightHeading ? `<div class="ocms-photo-split__heading">${escapeHtml(rightHeading)}</div>` : ''}
      ${rightDetailsLabel ? `<div class="ocms-photo-split__details-label">${escapeHtml(rightDetailsLabel)}</div>` : ''}
      ${rightDetails ? `<p class="ocms-photo-split__details">${escapeHtml(rightDetails)}</p>` : ''}
      ${rightCtaText ? `<div class="ocms-photo-split__btn"><a href="${escapeHtml(safeHref(rightCtaUrl))}" class="ocms-feature-btn">${escapeHtml(rightCtaText)}</a></div>` : ''}
    </div>` : ''}
  </div>
</section>`;
}

registerSection(
  {
    id: 'photo-split-reveal',
    name: 'Photo Split Reveal',
    description: 'Two full-height photos start overlapping near center, scroll-animate apart to flush 50/50 halves. Optional per-card text (eyebrow, heading, details, CTA) fixed to each photo — left card left-justified, right card right-justified.',
    category: 'content',
    expectedDataSource: 'static',
    requiredProps: [],
    optionalProps: [
      'leftImageUrl', 'leftImageAssetId', 'leftAlt',
      'rightImageUrl', 'rightImageAssetId', 'rightAlt',
      'leftEyebrow', 'leftHeading', 'leftDetails', 'leftDetailsLabel', 'leftCtaText', 'leftCtaUrl',
      'rightEyebrow', 'rightHeading', 'rightDetails', 'rightDetailsLabel', 'rightCtaText', 'rightCtaUrl',
      'animation',
    ],
  },
  renderPhotoSplitReveal,
  photoSplitRevealCSS,
);

// ===========================================
// SCATTER REVEAL
// ===========================================
// Two-panel scroll-driven section: on the left, 5 photos start
// visually clustered together near the panel's center, then scroll-
// animate apart to their own individual rest positions — some purely
// horizontal, some diagonal (choreography in
// ./scatter-reveal/choreography.ts, css.ts). On the right, a text
// panel holding a heading and a steps list (Max: "the other
// side is going to be fixed text saying 'Where to Begin' and then
// underneath that it's going to list the steps it takes to get
// started working with us") — unnumbered, sharing the
// heading's own left edge (changed 2026-09-23, Max: "our customers
// don't need numbers to count. Make all three share the same edge
// w/ the title").
// An ORIGINAL design, not a reference design recreation — belongs in this
// file, not feature-sections.ts, same reasoning as photo-split-reveal
// above.
//
// Sticky-pinned again (2026-09-20) — reverses the 2026-09-19 "NOT
// sticky-pinned" decision on purpose. Max: "let's make each step
// appear on scroll by itself and then reveal the second step," and,
// asked directly whether that should mean a taller, scroll-scrubbed
// section (bringing back some of the dwell the earlier fix removed)
// or a self-playing animation that keeps the section at exactly one
// viewport, chose the taller, scroll-scrubbed option explicitly. See
// SCATTER_REVEAL_SECTION_HEIGHT_VH's own doc comment
// (choreography.ts) for the full height/timing math — the short
// version: photo scatter is unchanged (still completes exactly as the
// pin engages), and the 3 steps reveal one at a time during the
// pinned dwell using the SAME shared view-timeline the photos already
// declare, via `contain`-phase ranges instead of `entry`-phase ones.
// The steps' own per-item ranges are computed at RENDER time (not
// file-level static CSS) since `items` is a free-form CMS array, not
// a fixed count — see renderScatterReveal's own inline <style> block,
// the same technique client-story (feature-sections.ts) already uses
// for its own dynamically-counted, scroll-staggered review blocks.
//
// Each photo gets a soft drop shadow for grounding, no white/cream
// polaroid-style border, and NO tilt — straightened, axis-aligned,
// per Max's own direct sequence of corrections (2026-09-19): first "it
// should look like you have polaroids on a table top" (added a white
// frame + per-photo tilt), then "i do not like the white borders at
// all. Revert that please." (dropped the frame's background/padding,
// kept the tilt + shadow), then "i don't like them crooked. straighten
// them out." (rotation now 0 for every photo — see choreography.ts).
// The __item-frame wrapper element and its per-photo rotate() CSS
// (below) are kept rather than removed even though every rotation
// value is currently 0 — a real, tested, working mechanism, and
// rotate(0deg) is a harmless no-op. It lives on a SEPARATE inner
// element from __item itself, not because rotation is active today,
// but because __item's own `transform` is fully owned by the
// scroll-driven translate animation (see css.ts) — CSS can only hold
// one `transform` value per element, so any future tilt would need
// this same separation regardless.
const scatterRevealCSS = `
.ocms-scatter {
  height: ${SCATTER_REVEAL_SECTION_HEIGHT_VH}vh;
  position: relative;
  background: var(--feature-cream, rgb(243,240,236));
}
.ocms-scatter__sticky {
  position: sticky; top: 0;
  height: 100vh; height: 100svh;
  overflow: clip;
}
.ocms-scatter__inner {
  position: relative;
  width: 100%; height: 100%;
  display: flex;
}
/* SCATTER_REVEAL_STAGE_MARGIN_PX lives here as real CSS padding, not
   as an inset baked into the choreography's percentage coordinates —
   see that constant's own doc comment (choreography.ts) for why.
   box-sizing:border-box keeps the padded box at exactly 50% of the
   section's own width rather than growing past it. */
.ocms-scatter__stage {
  width: 50%; height: 100%;
  box-sizing: border-box;
  padding: ${SCATTER_REVEAL_STAGE_MARGIN_PX}px;
}
/* The actual positioning context for .item's percentage-based top/
   left/width/height. A percentage offset on an absolutely positioned
   element resolves against its containing block's PADDING box — so
   if .stage itself (the padded element) were also the position:relative
   ancestor, .item's percentages would resolve against the FULL padded
   box and ignore the padding entirely, defeating the margin. Splitting
   the padding (on .stage) from the positioning context (here, sized to
   .stage's own CONTENT box by normal block layout) gives every .item a
   real, working inset for free. */
.ocms-scatter__stage-inner {
  position: relative;
  width: 100%; height: 100%;
}
.ocms-scatter__item {
  position: absolute;
}
.ocms-scatter__item-frame {
  width: 100%; height: 100%;
  box-shadow: 0 14px 30px rgba(0,0,0,0.18), 0 2px 6px rgba(0,0,0,0.08);
}
.ocms-scatter__item-frame img {
  width: 100%; height: 100%;
  display: block; object-fit: cover;
}
/* Each photo's REST position (its static top/left/width/height) is
   the single source of truth this section's choreography module
   computes its scroll-start "clustered" transform against — see
   scatter-reveal/choreography.ts's own header comment. Interpolated
   directly from SCATTER_REVEAL_CHOREOGRAPHY.photos so this position
   data is never hand-duplicated between the static layout and the
   animation math that depends on it. The per-photo tilt (rotation) is
   interpolated the same way, onto __item-frame — see this block's own
   header comment for why it lives on a separate element from __item's
   own scroll-driven transform. */
${SCATTER_REVEAL_CHOREOGRAPHY.photos
  .map(
    (photo) => `.ocms-scatter__item--${photo.id} {
  top: ${photo.top}%; left: ${photo.left}%; width: ${photo.width}%; height: ${photo.height}%;
}
.ocms-scatter__item--${photo.id} .ocms-scatter__item-frame {
  transform: rotate(${photo.rotation}deg);
}`,
  )
  .join('\n')}
.ocms-scatter__panel {
  width: 50%; height: 100%;
  display: flex; flex-direction: column; justify-content: center;
  padding: 48px;
  color: var(--feature-grey, rgb(33,35,37));
}
/* Every font-size in this panel bumped up dramatically 2026-09-20
   (Max: "Increase the size of the font for everything") — deliberate,
   large jumps (not a subtle nudge), each declared directly on this
   section's own selectors rather than the shared .ocms-feature-eyebrow/
   .ocms-feature-btn base classes, so this change stays scoped to this
   one section and never affects eyebrows/buttons elsewhere on the
   page. */
.ocms-scatter__eyebrow { color: rgba(33,35,37,0.6); font-size: 16px; }
.ocms-scatter__heading {
  font-size: clamp(40px, 4.6vw, 72px); font-weight: 400;
  line-height: 1.05; letter-spacing: -0.02em;
  margin: 20px 0 40px;
}
.ocms-scatter__steps {
  list-style: none; margin: 0; padding: 0;
  display: flex; flex-direction: column; gap: 32px;
}
/* Each step reveals on its own as the section scrolls (2026-09-20,
   Max: "let's make each step appear on scroll by itself and then
   reveal the second step") — animation-timeline reuses the SAME named
   timeline the photos already declare on .ocms-scatter
   (SCATTER_REVEAL_CHOREOGRAPHY.timelineName; see generateScatterCSS,
   below), just with a contain-phase range instead of the photos'
   own entry-phase one. The actual per-item animation-range values
   are NOT here — they depend on how many steps this specific page
   authored (items.length), so they're computed and emitted as an
   inline <style> block by renderScatterReveal itself, the same
   technique client-story (feature-sections.ts) already uses for its own
   dynamically-counted scroll-staggered blocks. This rule only
   declares the animation ITSELF (keyframe + timeline + fill mode) —
   every step plays the identical reveal, just at a different point on
   the shared scroll timeline. */
.ocms-scatter__step {
  /* No step-index circle anymore (removed 2026-09-23, Max: "our
     customers don't need numbers to count") — a plain block is all
     .ocms-scatter__step needs now; the old display:flex/gap existed
     only to lay the index circle out next to the title/description
     wrapper, which no longer exists. Removing it (rather than leaving
     an inert display:flex with a single child) also closes the actual
     visual gap Max asked for: with no left-hand circle + gap eating
     into the panel's own padding, every step's own title now starts at
     the exact same x-position as .ocms-scatter__heading above it —
     both are direct children of .panel with no additional offset. */
  animation: ocms-scatter-step-reveal linear both;
  animation-timeline: ${SCATTER_REVEAL_CHOREOGRAPHY.timelineName};
}
@keyframes ocms-scatter-step-reveal {
  from { opacity: 0; transform: translateY(20px); }
  to   { opacity: 1; transform: translateY(0); }
}
@supports not (animation-timeline: view()) {
  .ocms-scatter__step { animation: none; opacity: 1; transform: none; }
}
.ocms-scatter__step-title {
  font-size: 24px; font-weight: 500;
  margin: 0 0 8px;
}
.ocms-scatter__step-description {
  font-size: 19px; font-weight: 400;
  color: rgba(33,35,37,0.7);
  margin: 0;
}
.ocms-scatter__btn { margin-top: 40px; }
.ocms-scatter__btn .ocms-feature-btn { font-size: 13px; padding: 1.4rem 2.2rem; }
/* Choreography: view-timeline + per-photo translate keyframes
   generated from spec. Tunable parameters in
   scatter-reveal/choreography.ts. */
${generateScatterCSS(SCATTER_REVEAL_CHOREOGRAPHY)}
@media (max-width: 600px) {
  /* Mobile: the 5-photo scatter collapses to a plain 2-column grid
     (absolute clustering/scattering has no room to read on a
     phone-width viewport, and there is no scroll-driven "reveal" left
     to show once every photo is already a fixed grid cell), and the
     right panel drops from being a half-width column to a normal,
     full-width in-flow block below it. The frame's rotate() is reset
     too, defensively — every shipped rotation is 0 today (see
     choreography.ts), but a future nonzero tilt reading fine at
     desktop scale could still look like a broken layout in a narrow
     2-column grid, so this reset stays in place rather than being
     removed just because it's currently a no-op.
     top/left/width/height are reset directly on the BASE
     .ocms-scatter__item class (not the --item-N modifiers) here,
     deliberately relying on CSS source order rather than
     specificity: this rule and the per-item modifier rules above
     share the identical specificity (one class each), so the rule
     that comes LATER in this file's own source order wins for the
     same property — this @media block is that later rule. Same
     established technique this package's own mobile-alignment fix on
     photo-split-reveal already relies on and tests directly (see that
     section's own mobile card-content override). The tilt reset
     (.ocms-scatter__item .ocms-scatter__item-frame) deliberately
     matches the PER-ITEM rules' own two-class-selector shape (base
     item ancestor + item-frame, not the --item-N modifier) so both
     sides of the cascade tie on specificity (0,2,0) and source order
     alone decides — a bare single-class .ocms-scatter__item-frame
     override here would LOSE regardless of coming later, since
     specificity always outranks source order. animation: none is
     reset the same way as top/left/width/height, for the same reason
     — this section's own per-photo scroll animation (generateScatterCSS,
     above) has nothing to drive on a static grid. */
  .ocms-scatter { height: auto; }
  .ocms-scatter__sticky {
    position: relative; height: auto;
  }
  .ocms-scatter__inner {
    display: flex; flex-direction: column; height: auto;
  }
  /* Steps are simply visible immediately on mobile — no scroll-scrubbed
     reveal — matching this section's own established mobile
     simplification (the photo scatter animation is reset the same way,
     directly above). Same equal-specificity/source-order technique as
     every other mobile reset in this block: .step's base desktop rule
     (single class, 0,1,0) and this rule share identical specificity, so
     this LATER rule wins. */
  .ocms-scatter__step {
    animation: none; opacity: 1; transform: none;
  }
  .ocms-scatter__stage {
    width: 100%; height: auto;
    display: grid; grid-template-columns: 1fr 1fr;
    gap: 8px; padding: 24px;
  }
  /* .stage-inner exists purely to give .item's desktop percentages a
     real containing block separate from .stage's own padding (see
     .stage-inner's own doc comment above) — on mobile, .item is no
     longer positioned via percentages at all (reset directly below),
     and the grid needs its 5 .item children to be direct children of
     .stage for grid-template-columns to lay them out in 2 columns.
     display:contents removes .stage-inner from the box model entirely
     (it still exists in the DOM) without removing or re-parenting its
     children, so .item still becomes a real grid item of .stage. */
  .ocms-scatter__stage-inner {
    display: contents;
  }
  .ocms-scatter__item {
    top: auto; left: auto; width: 100%; height: 140px;
    animation: none;
  }
  .ocms-scatter__item .ocms-scatter__item-frame {
    transform: none;
  }
  .ocms-scatter__panel {
    width: 100%; height: auto;
    padding: 40px 24px;
  }
}
`;

function renderScatterReveal(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = d.eyebrow ? String(d.eyebrow) : '';
  const heading = d.heading ? String(d.heading) : '';
  const items = Array.isArray(d.items)
    ? (d.items as Array<{ title?: unknown; description?: unknown }>)
    : [];
  const ctaText = d.ctaText ? String(d.ctaText) : '';
  const ctaUrl = d.ctaUrl ? String(d.ctaUrl) : '#';
  // Reads ctx.props directly, never d — animation is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by
  // a dynamic ctx.data source. Applied to __inner, matching
  // photo-split-reveal's own precedent exactly.
  const animationClass = resolveAnimationClass(ctx.props);

  const photosHtml = SCATTER_REVEAL_CHOREOGRAPHY.photos
    .map((photo, i) => {
      const n = i + 1;
      const imageUrl = d[`item${n}ImageUrl`] ? String(d[`item${n}ImageUrl`]) : '';
      const imageAssetId = d[`item${n}ImageAssetId`] ? String(d[`item${n}ImageAssetId`]) : '';
      const src = imageUrl || (imageAssetId ? ctx.resolveAsset(imageAssetId) : '');
      const alt = d[`item${n}Alt`] ? String(d[`item${n}Alt`]) : '';
      return `<div class="ocms-scatter__item ocms-scatter__item--${photo.id}">
        <div class="ocms-scatter__item-frame">
          ${src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" />` : ''}
        </div>
      </div>`;
    })
    .join('\n');

  const stepsHtml = items
    .map((item) => {
      const title = item.title ? String(item.title) : '';
      const description = item.description ? String(item.description) : '';
      return `<li class="ocms-scatter__step">
        ${title ? `<div class="ocms-scatter__step-title">${escapeHtml(title)}</div>` : ''}
        ${description ? `<p class="ocms-scatter__step-description">${escapeHtml(description)}</p>` : ''}
      </li>`;
    })
    .join('\n');

  // Per-step scroll-reveal ranges, computed here (not static file-level
  // CSS) because `items` is a free-form CMS array — the number of
  // steps a real page authors isn't fixed the way the 5 photos are.
  // Every step but the LAST reveals near the START of its own equal
  // share ("slot") of the contain range, then holds fully visible
  // until the next step's slot begins — real reading time between
  // reveals. The LAST step is the deliberate exception: its reveal
  // window is placed to END exactly at contain 100% (pin release)
  // instead of starting near its slot's own beginning, so its own
  // "hold" happens BEFORE it reveals, not after — the section is
  // fully pinned reading step N-1 for a while, then step N pops in
  // and the pin releases essentially immediately. That is what keeps
  // this design honoring "no hold up" as closely as possible (see
  // SCATTER_REVEAL_SECTION_HEIGHT_VH's own doc comment,
  // choreography.ts) despite genuinely needing real scroll room now.
  const stepCount = items.length;
  const stepRevealWidth = stepCount > 0 ? Math.min(8, 100 / stepCount / 2) : 0;
  const stepRangeCSS = items
    .map((_, i) => {
      const isLast = i === stepCount - 1;
      const slot = 100 / stepCount;
      const end = isLast ? 100 : i * slot + stepRevealWidth;
      const start = isLast ? 100 - stepRevealWidth : i * slot;
      return `.ocms-scatter__step:nth-child(${i + 1}) { animation-range: contain ${start.toFixed(2)}% contain ${end.toFixed(2)}%; }`;
    })
    .join('\n');

  return `${stepRangeCSS ? `<style>${stepRangeCSS}</style>` : ''}
<section class="ocms-scatter">
  <div class="ocms-scatter__sticky">
    <div class="ocms-scatter__inner${animationClass}">
      <div class="ocms-scatter__stage">
        <div class="ocms-scatter__stage-inner">
          ${photosHtml}
        </div>
      </div>
      <div class="ocms-scatter__panel">
        ${eyebrow ? `<div class="ocms-feature-eyebrow ocms-scatter__eyebrow">${escapeHtml(eyebrow)}</div>` : ''}
        ${heading ? `<div class="ocms-scatter__heading">${escapeHtml(heading)}</div>` : ''}
        ${items.length ? `<ol class="ocms-scatter__steps">${stepsHtml}</ol>` : ''}
        ${ctaText ? `<div class="ocms-scatter__btn"><a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-feature-btn">${escapeHtml(ctaText)}</a></div>` : ''}
      </div>
    </div>
  </div>
</section>`;
}

registerSection(
  {
    id: 'scatter-reveal',
    name: 'Scatter Reveal',
    description: 'Two-panel sticky-pinned scroll section: 5 variable-sized photos start clustered together on the left, scatter apart to individual positions (some horizontal, some diagonal) as the pin engages, like photos scattered on a table. On the right, an unnumbered steps list (sharing the heading\'s own left edge) reveals one step at a time as the user keeps scrolling through the pinned dwell.',
    category: 'content',
    expectedDataSource: 'static',
    requiredProps: ['heading', 'items'],
    optionalProps: [
      'eyebrow',
      'item1ImageUrl', 'item1ImageAssetId', 'item1Alt',
      'item2ImageUrl', 'item2ImageAssetId', 'item2Alt',
      'item3ImageUrl', 'item3ImageAssetId', 'item3Alt',
      'item4ImageUrl', 'item4ImageAssetId', 'item4Alt',
      'item5ImageUrl', 'item5ImageAssetId', 'item5Alt',
      'ctaText', 'ctaUrl',
      'animation',
    ],
  },
  renderScatterReveal,
  scatterRevealCSS,
);

// ===========================================
// NEXT STEPS GRID
// ===========================================
// A 2x2 grid of 4 "what would you like to do next" CTA cards — one
// deliberately highlighted (solid dark fill, inverted/cream text) as
// the primary action, the other three sharing a plain outlined
// treatment. 2026-09-23, Max: drawing on
// https://focuspipe.com/#portfolio's own "Pick what you need. I'll
// point you in the right direction." card grid (a 2x2 grid, one
// accent-filled card, each card carrying a small eyebrow label, a
// bold heading naming the action, a short description, and a bottom
// link+arrow row) — reused here as a real site-specific set of 4
// actions: "Book a First Fitting or Learn More About Fabrics or Learn
// More About the business or Speak with Someone." Deliberately
// re-themed to this site's own existing cream/charcoal palette rather
// than the reference's dark background + orange accent (Max, asked
// directly via AskUserQuestion: "Light/cream, matching the rest of
// the site") — the highlighted card originally used the same charcoal
// fill this codebase's other "inverted" treatments use (photo-split-
// reveal's card-content, showroom-banner). It now takes the active
// theme's brand colour instead, written as
// var(--feature-blue, <palette.brand>) — matching this file's own established
// var(--feature-cream, ...)/var(--feature-grey, ...) idiom (a semantic
// name + real fallback value, since neither of those is ever actually
// DEFINED as a real CSS custom property anywhere in this codebase
// either — confirmed via a repo-wide grep before choosing this
// pattern — the fallback IS the real, only value in practice) rather
// than routing through the generic, brand-guide-overridable
// --color-primary theme variable this specific literal hex is not
// tied to. This section's own header no longer claims a strictly
// cream/charcoal-only palette as a result, a real, deliberate,
// disclosed departure from it. Same call now applies to :hover on ANY
// card (Max: "the highlight should change on mouseover to whichever
// card we're looking at") — the blue treatment isn't exclusive to the
// author-marked highlighted card anymore, it also previews on hover.
//
// No choreography module, no scroll-driven animation — unlike
// photo-split-reveal/scatter-reveal, this section has no geometry or
// timing to get right; it's a plain content grid using this file's
// standard `animation` look-prop (resolveAnimationClass) for its
// entrance, same as most other static sections in this codebase.
// `items` is a free-form array (not a fixed count like scatter-
// reveal's 5 photos) so a future 3- or 5-card variant still renders
// sanely — the grid is CSS `repeat(auto-fit, minmax(...))`-free by
// deliberate choice, using a fixed 2-column `grid-template-columns`
// instead, since the reference's own 2x2 layout (not a flexible wrap)
// is specifically what was asked for; an odd item count simply leaves
// a gap in the final row rather than reflowing to fill it.
const nextStepsGridCSS = themedCss(({ brand }) => `
.ocms-next-steps {
  position: relative;
  background-color: var(--feature-cream, rgb(243,240,236));
  background-image: var(--ocms-next-steps-bg, none);
  background-size: cover;
  background-position: center;
  color: var(--feature-grey, rgb(33,35,37));
  padding: 96px 48px;
}
/* DARK overlay — same convention hero's own background-photo sections
   already use (a partial-opacity black tint over the photo; hero.ts:79
   uses rgba(0,0,0,0.45), hero-variants.ts:38 uses rgba(0,0,0,0.4) — 0.55
   here is this section's own tuned value, not a literal match to either).
   Restored 2026-10-05: an earlier version of this feature used a light
   cream overlay, which collided with pre-existing dark-overlay customCss
   already live on /custom and /custom-orders (that leftover customCss
   produced transparent "invisible" cards and cream-on-cream text against
   the new light overlay — a genuinely broken, washed-out page). See
   .ocms-next-steps--has-bg below for the restored design, directly
   transcribed from that real, live customCss rather than redesigned.
   The custom property name --ocms-next-steps-overlay is unchanged so
   that leftover page-level customCss keeps working unmodified.
   pointer-events: none so this never blocks the intro text or card links
   stacked above it. Only rendered when a real background is set — see
   renderNextStepsGrid.
   STACKING ORDER: position:absolute descendants with z-index:auto (this
   rule) paint AFTER in-flow static descendants regardless of DOM order —
   .ocms-next-steps__intro and .ocms-next-steps__grid below need their
   own position:relative;z-index:1 or this overlay paints on top of them,
   not behind. Same mechanism as hero-variants.ts's own
   .ocms-hero-fixed__overlay/__content pair (lines 209-214 of that file).
   See next-steps-grid.test.ts's "stacking order" test for the regression
   guard. */
.ocms-next-steps__bg-overlay {
  position: absolute; inset: 0;
  background: rgba(0,0,0,var(--ocms-next-steps-overlay, 0.55));
  pointer-events: none;
}
.ocms-next-steps__intro {
  position: relative; z-index: 1;
  max-width: 640px;
  margin: 0 auto 48px;
  text-align: center;
}
.ocms-next-steps__eyebrow {
  color: rgba(33,35,37,0.6);
  justify-content: center;
}
.ocms-next-steps__heading {
  font-size: clamp(32px, 3.6vw, 56px); font-weight: 400;
  line-height: 1.05; letter-spacing: -0.02em;
  margin: 16px 0 0;
}
.ocms-next-steps__description {
  font-size: 16px; font-weight: 400;
  color: rgba(33,35,37,0.7);
  margin: 16px 0 0;
}
.ocms-next-steps__grid {
  position: relative; z-index: 1;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  max-width: 1100px;
  margin: 0 auto;
}
.ocms-next-steps__card {
  display: flex; flex-direction: column;
  box-sizing: border-box;
  padding: 40px;
  border: 1px solid rgba(33,35,37,0.16);
  background: var(--feature-cream, rgb(243,240,236));
  text-decoration: none;
  color: inherit;
  /* background-color + color added 2026-09-23 alongside the hover
     highlight below — border-color/transform alone used to be enough
     when hover only nudged the border a shade darker; now hover swaps
     the whole card to the blue fill, so that transition needs to be
     smooth too, not an abrupt snap. */
  transition: border-color 0.3s cubic-bezier(0.4, 0, 0, 1), transform 0.3s cubic-bezier(0.4, 0, 0, 1), background-color 0.3s cubic-bezier(0.4, 0, 0, 1), color 0.3s cubic-bezier(0.4, 0, 0, 1);
}
/* Hover previews the SAME blue treatment as the author-marked
   --highlighted card (below) on WHICHEVER card the cursor is over —
   2026-09-23, Max: "the highlight should change on mouseover to
   whichever card we're looking at." */
.ocms-next-steps__card:hover {
  background: var(--feature-blue, ${brand});
  color: var(--feature-cream, rgb(243,240,236));
  border-color: var(--feature-blue, ${brand});
  transform: translateY(-2px);
  /* Without this, critical-css.ts's global "a:hover { text-decoration:
     underline; }" wins on hover: element+pseudo (0,1,1) beats the base
     rule's bare class (0,1,0), underlining every word in the card. */
  text-decoration: none;
}
/* The one author-marked highlighted card (items[].highlighted) — solid
   fill at rest, cream text. Changed 2026-09-23 (Max: "make the
   charcoal bit that's highlighted be the brand blue", then the
   real hex directly: "${brand}") from var(--feature-grey) to
   var(--feature-blue, ${brand}) — see this section's own header comment
   for the full provenance. */
.ocms-next-steps__card--highlighted {
  background: var(--feature-blue, ${brand});
  color: var(--feature-cream, rgb(243,240,236));
  border-color: var(--feature-blue, ${brand});
}
/* MUTUAL EXCLUSIVITY, corrected 2026-09-23 (Max, live feedback: "Even
   if i'm mousover #4, #1 is always lit up. That needs to be changed.
   It shoudl be lit up by default but reverts to behavior of all the
   other boxes.") — an EARLIER version of this rework deliberately made
   hover ADDITIVE to --highlighted (both the author-marked card AND
   whichever card is hovered could be blue at the same time), reasoning
   Max's own prior wording ("change... to whichever card") only asked
   for the highlight to ALSO appear on hover, not to be removed from
   its default card. Max's own follow-up correction makes clear that
   reading was wrong: only ONE card should ever be lit at a time — the
   highlighted card by default, but the HOVERED card whenever the
   cursor is over a different one, with the highlighted card reverting
   to the exact same plain look every other non-hovered card has.
   Plain CSS :hover on .card alone can't express "un-light MY sibling
   while I'm hovered" — this rule uses :has() on the shared .grid
   ancestor to detect "some card in this grid is currently hovered",
   then resets --highlighted's own background/color/border back to the
   ordinary base-card values (mirrored explicitly from
   .ocms-next-steps__card's own base rule above, not something
   revert/unset could safely express against another rule of equal
   specificity) — but ONLY when --highlighted ITSELF is not the
   hovered card (:not(:hover)), so hovering the highlighted card
   directly still just shows its own normal hover state (a no-op,
   already the same blue) rather than an odd on-off flicker. */
.ocms-next-steps__grid:has(.ocms-next-steps__card:hover) .ocms-next-steps__card--highlighted:not(:hover) {
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
  border-color: rgba(33,35,37,0.16);
}
/* --has-bg: dark-on-photo text + transparent cards, directly transcribed
   from the real, live production customCss on /custom and
   /custom-orders (read via a direct database query during this
   incident's investigation, not independently redesigned) — so the photo
   shows through the cards instead of a solid fill blocking most of it.
   This includes flattening the author-marked "highlighted" card
   (.ocms-next-steps__card--highlighted) to the SAME transparent/
   cream-border treatment as every other card: the real leftover
   customCss made no distinction between them in has-bg mode, so neither
   does this restoration. Every rule here is scoped under --has-bg so a
   next-steps-grid instance with no photo (the common case site-wide) is
   entirely unaffected — this moves what was a page-level !important hack
   into a real component default.
   .ocms-next-steps.ocms-next-steps--has-bg (a compound selector, not a
   bare class) deliberately raises this rule's specificity above the base
   .ocms-next-steps background-color rule above — a bare .ocms-next-
   steps--has-bg selector has the SAME specificity (0,1,0) as .ocms-next-
   steps itself, so without this it would only win by being written later
   in source order, the exact "two CSS declarations, equal specificity,
   order decides" fragility this whole incident was about. See next-steps-
   grid.test.ts's "strictly higher CSS specificity" test. Solid
   colors use var(--feature-cream, ...)/var(--feature-grey, ...) rather than
   bare rgb() literals, matching this file's own established theming
   convention (.ocms-next-steps, .ocms-next-steps__card, etc. above) —
   alpha-blended values (rgba(243,240,236,0.x)) stay hardcoded since a
   custom property can't be alpha-blended without a separate RGB-
   components token this file doesn't define.
   CLEANED UP 2026-10-05, with Max's explicit go-ahead: the leftover
   page-level !important customCss on /custom and /custom-orders (that
   this restoration was transcribed from) was fully redundant with the
   rules above — re-verified first (value-for-value identical, confirmed
   harmless via a combined render before touching anything), then removed
   via a direct PATCH to each page's customCss, keeping only the one real
   per-page tuning value that isn't redundant
   (--ocms-next-steps-overlay: 0.6, different from this component's own
   0.55 fallback). Re-verified live afterward: both pages render
   byte-identical to before the cleanup. spoke-page/alt-demo's
   own customCss (see BLAST RADIUS below) was NOT touched by this
   cleanup — out of scope for this pass, left for a future one if ever
   worth doing.
   BLAST RADIUS, checked directly against production (not assumed): this
   overlay-default flip (light cream -> dark) changes the default for
   EVERY page using backgroundUrl/backgroundAssetId on this section, not
   just /custom and /custom-orders — a live query of every
   next-steps-grid CmsViewSlot site-wide found 2 more:
   /custom-orders/spoke-page and /custom-orders-alt-demo.
   Both already carry their own customCss setting
   --ocms-next-steps-overlay: 0.55 and forcing the heading cream
   (spoke-page's own customCss comment: "there is no image
   behind our picker so I don't see the effect showing up" — written
   2026-10-01, before this section ever actually rendered a background at
   all, anticipating the exact mechanism this fix finally delivers).
   Re-verified both via the same combined-render technique as the
   paragraph above — no collision, both render correctly dark-on-photo
   for the first time.
   Both verification claims above are backed by REAL, COMMITTED evidence
   (not just this comment's own prose) at .autocode/modules/cms/evidence/
   next-steps-grid-dark-overlay-restoration/ — the real customCss for all
   4 affected pages (pulled directly from production) and the real
   site-wide blast-radius query output, PLUS a combined-render HTML
   harness and a real browser screenshot for /custom specifically (the
   other 3 pages were independently re-verified live via the identical
   technique during this fix but their own harness/screenshot weren't
   separately committed — see that directory's own README for the
   disclosed reasoning). Same evidence-directory convention as the
   sibling next-steps-grid-bg-opacity/ directory from this same incident. */
.ocms-next-steps.ocms-next-steps--has-bg {
  background-color: var(--feature-grey, rgb(33,35,37));
  color: var(--feature-cream, rgb(243,240,236));
}
.ocms-next-steps--has-bg .ocms-next-steps__eyebrow {
  color: rgba(243,240,236,0.7);
}
.ocms-next-steps--has-bg .ocms-next-steps__description {
  color: rgba(243,240,236,0.8);
}
.ocms-next-steps--has-bg .ocms-next-steps__card,
.ocms-next-steps--has-bg .ocms-next-steps__card--highlighted {
  background: transparent;
  border-color: rgba(243,240,236,0.4);
  color: var(--feature-cream, rgb(243,240,236));
}
.ocms-next-steps--has-bg .ocms-next-steps__card:hover {
  background: var(--feature-cream, rgb(243,240,236));
  border-color: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-next-steps--has-bg .ocms-next-steps__grid:has(.ocms-next-steps__card:hover) .ocms-next-steps__card--highlighted:not(:hover) {
  background: transparent;
  border-color: rgba(243,240,236,0.4);
  color: var(--feature-cream, rgb(243,240,236));
}
.ocms-next-steps--has-bg .ocms-next-steps__card-link {
  border-top-color: rgba(243,240,236,0.3);
}
/* Without this, the divider line above a card's CTA text stays a faint
   cream-on-cream hairline (rgba(243,240,236,0.3) against the hovered
   card's own now-cream background) at exactly the moment the card is
   being actively interacted with — flip it to match the hovered state's
   dark text instead. */
.ocms-next-steps--has-bg .ocms-next-steps__card:hover .ocms-next-steps__card-link {
  border-top-color: rgba(33,35,37,0.3);
}
.ocms-next-steps__card-eyebrow {
  font-size: 11.2px; font-weight: 600;
  text-transform: uppercase; letter-spacing: 0.1em;
  opacity: 0.6;
}
.ocms-next-steps__card-title {
  font-size: 24px; font-weight: 500;
  line-height: 1.15;
  margin: 16px 0 0;
}
.ocms-next-steps__card-description {
  font-size: 15.2px; font-weight: 400;
  line-height: 1.5;
  opacity: 0.7;
  margin: 12px 0 0;
  flex: 1 0 auto;
}
.ocms-next-steps__card-link {
  display: flex; align-items: center; justify-content: space-between;
  gap: 12px;
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid rgba(128,128,128,0.24);
  font-size: 13px; font-weight: 500;
  text-transform: uppercase; letter-spacing: 0.06em;
}
.ocms-next-steps__card-arrow {
  display: block;
  transition: transform 0.3s cubic-bezier(0.4, 0, 0, 1);
}
.ocms-next-steps__card:hover .ocms-next-steps__card-arrow {
  transform: translate(4px, -4px);
}
@media (max-width: 700px) {
  .ocms-next-steps { padding: 64px 24px; }
  .ocms-next-steps__grid {
    grid-template-columns: 1fr;
  }
  .ocms-next-steps__card { padding: 32px; }
}

/* ── Sticky-reveal variant (stickyReveal:true, opt-in, off by default —
   every existing caller of this section is byte-identical) ───────────
   2026-10-01, Max: "let's do our new What Would You Like to Do Next
   picker. But I would like it to transition like the third section on
   the home page (but instead of two panels, it's one panel)." The
   homepage's third section is text-cta's own two-panel sticky-pin
   crossfade (feature-sections.ts: a tall section with a position:sticky,
   100vh-tall inner that locks in place while the section scrolls
   underneath it, panel 1 sits there plainly, panel 2 fades+rises in
   partway through, both hold, then it releases). Same sticky-pin
   mechanic here, but with only ONE panel — and per Max's own answer to
   a direct follow-up question (AskUserQuestion), it reveals IMMEDIATELY
   on lock rather than copying the homepage's blank-pause-then-crossfade
   pacing, with a shorter overall scroll height (170vh vs. the
   homepage's 200vh) to match that snappier read.

   Math (same formula as text-cta's own comment): for a section H vh
   tall pinned in a 100vh viewport, the named view-timeline's "cover"
   span is H+100vh (entry to exit); the sticky inner locks at
   100/(H+100) and unlocks at H/(H+100). H=170 -> cover span 270vh,
   lock ≈ 37% (≈ 100vh of scroll), unlock ≈ 63%.

   Reveal distance widened from 22px to 150px (2026-10-01, Max: "I don't
   want them to just appear... should be scrolling up") — see the
   panel's own rule below for why 150px (not an arbitrary round number)
   actually produces a visible slide rather than a fade.

   REVEAL TIMING changed from cover-%-anchored to entry-%-anchored
   (2026-10-01, Max: "I'd like the animation to start as soon as the
   section appears" — the exact same fix already applied once to
   photo-split-reveal for the identical complaint, see that section's
   own choreography.ts comment). Previously the reveal sat frozen at
   its starting state for the WHOLE scroll-in approach (0 -> ~100vh)
   and only began once the sticky inner actually locked, over a short
   37%->49% cover-% window. Now both .panel and .bg animate across
   entry 0% entry 100% instead — the section's own entry phase, i.e.
   while it is still scrolling into view, BEFORE the sticky lock. Per
   the CSS Scroll-Driven Animations spec, entry's range length is
   min(subject height, viewport height); this subject (170vh) is taller
   than the viewport (100vh), so entry's full length is exactly 100vh
   of scroll — which, not by coincidence, is the SAME scroll position
   as the lock point above (100/(H+100) * (H+100)vh = 100vh). So the
   reveal now completes gradually DURING the approach and is already
   fully settled by the moment the section locks, rather than starting
   fresh at that moment.

   This variant does NOT use .ocms-next-steps--has-bg/.__bg-overlay
   (above) — a sticky-pinned instance paints its own background photo
   and dark scrim on .__bg/.__sticky::before instead (so they stay
   pinned WITH the content rather than scrolling independently
   underneath it), both still driven by the SAME --ocms-next-steps-bg/
   --ocms-next-steps-overlay custom properties the non-sticky path
   reads, set on the section root by renderNextStepsGrid either way. */
.ocms-next-steps--sticky-reveal {
  height: 170vh;
  height: 170svh;
  position: relative;
  padding: 0;
  background-image: none;
}
.ocms-next-steps__sticky {
  position: sticky;
  top: 0;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  display: flex;
  align-items: center;
  padding: 96px 48px;
  /* background-image moved OFF this element onto .__bg below (desktop —
     see that rule's own comment) and restored here, unconditionally,
     ONLY inside the max-width:700px block further down (the plain,
     unanimated mobile fallback — unchanged from this element's own
     pre-existing mobile behavior before the grow-reveal below existed). */
  /* overflow:clip, never hidden — a now-familiar bug class in this
     package (text-cta--multi's own identical sticky wrapper, and
     text-blocks's image container, both 2026-10-01): overflow:hidden
     establishes a scroll container, which can silently hijack a
     descendant's own animation-timeline. Not load-bearing for THIS
     panel specifically (its animation is bound to the section's own
     named view-timeline below, not a view()-timeline resolved against
     an ancestor) — kept for consistency with this package's
     established convention of never reaching for hidden on a
     purely-visual-clipping wrapper, so a future edit here can't
     silently reintroduce that exact class of bug. */
  overflow: clip;
}
/* Background photo layer — a real, separate child (not .sticky's own
   CSS background-image anymore), so it can carry its OWN transform
   animation independent of .panel's. 2026-10-01, Max: "I wanted that
   background image to have the corners grow like how we have that same
   effect on the two cards on the home page" — the home page's third
   section (photo-split-reveal, see photo-split-reveal/choreography.ts)
   is two 50%-wide photo panels that start pulled in toward the
   section's own center (overlapping) and translateX OUTWARD to flush
   against their own edges as you scroll — the visible read is each
   panel's own outer corners "shooting out to the sides." This section
   has one photo, not two, so the direct translation is a single-layer
   equivalent: the photo starts ZOOMED IN (its true corners pushed
   outside the visible frame, cropped off) and settles DOWN to its
   normal, fully-framed size — the corners "grow" into view as the crop
   pulls back, the same center-anchored outward-growth read as the
   homepage's two panels, applied to one element instead of two.

   TWO real corrections landed on this one property, 2026-10-01, both
   from the same root complaint — Max: "the background I see is gray, I
   don't want to see that. I want just the image, not the background."
   (1) The ORIGINAL version scaled the photo DOWN from a smaller state
   (transform: scale(0.75) -> scale(1)), which left empty margin around
   it — margin that showed whatever's behind .bg (nothing painted here;
   .sticky itself has no background of its own), i.e. this section's own
   cream background, exactly the "gray" Max was seeing. (2) The FIRST
   attempted fix swapped to clip-path: inset(12%) -> inset(0%), reasoning
   that masking a full-size background-image would never expose a gap —
   that reasoning was WRONG: clip-path doesn't make the masked-out
   region show more of the image, it makes that region show NOTHING
   (fully transparent), which falls through to the exact same cream
   background as (1) — confirmed live via getComputedStyle on a real
   scroll frame before landing this fix. The ACTUAL fix: scale UP from
   beyond 100% (1.3) DOWN to 100% (1), never below — the image is
   therefore ALWAYS at least its own full container size at every frame
   of the animation (never smaller), so .sticky's own overflow:clip has
   excess image to trim at every point, never an empty gap to reveal.
   This is the only one of the three techniques where "always 100%
   photo, never any background" is true BY CONSTRUCTION rather than by
   hoping the masked/shrunk region never has to render anything.
   Z-INDEX, not DOM/pseudo-element paint order, controls layering here
   on purpose: 0 (this), 1 (the scrim ::before, below), 2 (.panel) —
   explicit and unambiguous, now that there are 3 stacked layers instead
   of 2 (a plain background + one pseudo-element could rely on
   ::before's always-painted-first default, but a 3rd real layer makes
   that implicit ordering too easy to get wrong on a future edit). */
.ocms-next-steps__bg {
  position: absolute;
  inset: 0;
  background-image: var(--ocms-next-steps-bg, none);
  background-size: cover;
  background-position: center;
  z-index: 0;
  /* animation itself set per-instance in inline <style>, same pattern
     and same animation-range as .panel below — grows in lockstep with
     the card content, not on its own separate timing. */
  transform: scale(1.3);
}
@keyframes ocms-ns-bg-grow {
  from { transform: scale(1.3); }
  to   { transform: scale(1);   }
}
.ocms-next-steps__sticky::before {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, var(--ocms-next-steps-overlay, 0));
  pointer-events: none;
  z-index: 1;
}
.ocms-next-steps__panel {
  position: relative;
  z-index: 2;
  width: 100%;
  opacity: 0;
  /* 150px, not the original 22px — Max, 2026-10-01: "I don't want them
     to just appear... should be scrolling up." A 22px nudge read as a
     fade with barely-perceptible motion; 150px is large enough to carry
     the panel's starting position past the sticky wrapper's own
     overflow:clip edge (align-items:center + 96px padding leaves less
     than 150px of slack below the panel's resting position at common
     viewport heights), so the card grid genuinely starts partially
     cropped below its final position and visibly rises/scrolls up into
     place, rather than fading into existence in situ. */
  transform: translateY(150px);
  /* animation itself (animation-timeline + animation-range) is set
     per-instance in inline <style>, matching text-cta's own pattern —
     a real named view-timeline tied to the section's own scroll
     extent can't be expressed as a shared, instance-agnostic rule. */
}
@keyframes ocms-ns-panel-in {
  from { opacity: 0; transform: translateY(150px); }
  to   { opacity: 1; transform: translateY(0); }
}
@supports not (animation-timeline: view()) {
  /* animation: ocms-ns-panel-in / ocms-ns-bg-grow — referenced
     per-instance in inline <style> */
  .ocms-next-steps__panel { opacity: 1; transform: none; }
  .ocms-next-steps__bg { transform: scale(1); }
}
@media (max-width: 700px) {
  /* Sticky-pinning a 2x2-grid-turned-single-column stack of 4 full
     cards inside a fixed 100dvh box risks genuinely hiding cards 3/4
     below the fold on a short phone screen with no way to reach them
     (unlike text-cta's own sticky content, which is always short
     enough to never overflow). Disabled back to the plain static
     layout at the SAME breakpoint next-steps-grid's own grid already
     stacks to one column at — matching the established convention
     elsewhere in this package of turning off a scroll-driven effect
     once the layout drops to single-column mobile flow (about-story's
     portrait pair, text-blocks's image). The per-instance inline
     <style> below only ever attaches the animation at
     min-width:701px, so there's no animation left running here to
     override — this block only needs to restore the plain static
     box model and the panel's own visibility. */
  .ocms-next-steps--sticky-reveal {
    height: auto;
    position: static;
    padding: 64px 24px;
  }
  .ocms-next-steps__sticky {
    position: static;
    height: auto;
    display: block;
    padding: 0;
    /* Restored here, unconditionally — the plain, unanimated mobile
       fallback (.__bg below is hidden entirely on this breakpoint, so
       nothing else paints the photo on mobile without this). */
    background-image: var(--ocms-next-steps-bg, none);
    background-size: cover;
    background-position: center;
  }
  .ocms-next-steps__bg {
    /* .__bg is position:absolute against .sticky's own box — once
       .sticky drops to position:static+height:auto above, .__bg's
       inset:0 would resolve against the next positioned ancestor (the
       section root) instead, covering the WHOLE stacked mobile layout
       at zero-or-undefined height (position:absolute content doesn't
       contribute to an auto-height ancestor's own height). Hidden
       outright rather than fighting that — .sticky's own restored
       background-image above is this breakpoint's real fallback. */
    display: none;
  }
  .ocms-next-steps__panel {
    opacity: 1;
    transform: none;
  }
}
`);

// A closing section can show the inquiry form instead of the card grid by
// carrying an `inquiry` object (locations, submitText, returnPath, ...). The
// slot stays a next-steps-grid, so a page template that requires that
// component keeps matching.
function renderNextStepsInquiry(ctx: SectionContext, inquiry: Record<string, unknown>): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  // Same background choice as the card layout: a raw url wins, otherwise the
  // asset id is resolved.
  const backgroundUrl = d.backgroundUrl || (d.backgroundAssetId ? ctx.resolveAsset(String(d.backgroundAssetId)) : '');
  const merged = { ...inquiry, heading: d.heading, backgroundUrl };
  return renderInquiryForm({ ...ctx, data: merged });
}

function renderNextStepsGrid(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const inquiry = d.inquiry;
  if (typeof inquiry === 'object' && inquiry !== null && !Array.isArray(inquiry)) {
    return renderNextStepsInquiry(ctx, inquiry as Record<string, unknown>);
  }
  const eyebrow = d.eyebrow ? String(d.eyebrow) : '';
  const heading = d.heading ? String(d.heading) : '';
  const description = d.description ? String(d.description) : '';
  const items = Array.isArray(d.items)
    ? (d.items as Array<{ eyebrow?: unknown; title?: unknown; description?: unknown; ctaText?: unknown; ctaUrl?: unknown; highlighted?: unknown }>)
    : [];
  // backgroundUrl/backgroundAssetId — real LOOK fields (see look-words.ts),
  // added because `backgroundAssetId` had been present in this section's
  // REAL live content on both /custom and /custom-orders since the Hub
  // Template Unification but was silently never rendered (this section had
  // no background-image support at all until now — Max reported "just a
  // white background," confirmed by direct code read, not a content bug).
  // Dual-field read mirrors hero.ts/hero-variants.ts's own established
  // convention exactly: a raw URL wins if both are set, otherwise resolve
  // the asset id. Read from `d` (not ctx.props-only), same as hero's own
  // identical fields — HONEST DISCLOSURE (WorldClass cycle 1, Architecture):
  // this is NOT actually risk-free the way `animation`'s own ctx.props-only
  // read is. `expectedDataSource: 'static'` below is advisory metadata
  // only, not enforced — if this section's slot were ever given a genuinely
  // dynamic dataSource, `d` would resolve to `ctx.data` entirely and a
  // shared preset's own `backgroundUrl` (set via `ctx.props`) would be
  // silently dropped, the exact live-link-breaking failure class
  // `animation`'s stronger read exists to prevent. Inert today (no real
  // next-steps-grid slot uses a dynamic dataSource) and inherited unchanged
  // from hero.ts/hero-variants.ts's own pre-existing pattern, not newly
  // introduced here — not fixed in this diff since doing so correctly
  // would mean revisiting that shared pattern across every section that
  // uses it, a larger change than this task's own scope.
  const bgUrl = d.backgroundUrl ? String(d.backgroundUrl) : '';
  const bgAssetId = d.backgroundAssetId ? String(d.backgroundAssetId) : '';
  // A truthy-but-unsafe backgroundUrl (e.g. a javascript: scheme) wins
  // unconditionally over a valid backgroundAssetId — sanitizeCssUrl runs
  // AFTER this fallback choice, so an unsafe URL never falls through to
  // the asset id, it just renders no background at all. Inherited
  // unchanged from hero.ts/hero-variants.ts's own identical bgUrl ||
  // resolveAsset(bgAssetId) fallback order — not a new gap, and not
  // fixed here for the same reason the dataSource risk above isn't.
  const bgSrc = bgUrl || (bgAssetId ? ctx.resolveAsset(bgAssetId) : '');
  const safeBg = sanitizeCssUrl(bgSrc);
  // Not run through escapeHtml, unlike eyebrow/heading/description below —
  // deliberately, matching hero.ts/hero-variants.ts's own identical
  // `style="--ocms-hero-bg: url('${safeBg}')"` construction verbatim
  // (hero-variants.ts:601,724; hero.ts:193). sanitizeCssUrl's own encode
  // set already covers both HTML attribute-breakout quote characters
  // (' and ", both %-encoded, confirmed in image-utils.ts:191) so a
  // second escapeHtml layer here wouldn't close any real gap — it would
  // only double-encode a URL that's never supposed to contain literal
  // HTML entities in the first place. Flagged by WorldClass cycle 2
  // (Architecture) as an inconsistent defense-in-depth posture within
  // this one function; left as-is to match the sibling pattern rather
  // than diverge from it in only one of several near-identical call sites.
  const style = safeBg ? ` style="--ocms-next-steps-bg: url('${safeBg}')"` : '';
  // Reads ctx.props directly, never d — animation is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by
  // a dynamic ctx.data source. Applied to __grid, matching this
  // codebase's established precedent of applying entrance classes to
  // the content wrapper, not the section root.
  const animationClass = resolveAnimationClass(ctx.props);

  const cardsHtml = items
    .map((item) => {
      const cardEyebrow = item.eyebrow ? String(item.eyebrow) : '';
      const title = item.title ? String(item.title) : '';
      const cardDescription = item.description ? String(item.description) : '';
      const ctaText = item.ctaText ? String(item.ctaText) : '';
      const ctaUrl = item.ctaUrl ? String(item.ctaUrl) : '#';
      const highlighted = item.highlighted === true;
      const cardClass = `ocms-next-steps__card${highlighted ? ' ocms-next-steps__card--highlighted' : ''}`;
      return `<a href="${escapeHtml(safeHref(ctaUrl))}" class="${cardClass}">
        ${cardEyebrow ? `<div class="ocms-next-steps__card-eyebrow">${escapeHtml(cardEyebrow)}</div>` : ''}
        ${title ? `<div class="ocms-next-steps__card-title">${escapeHtml(title)}</div>` : ''}
        ${cardDescription ? `<p class="ocms-next-steps__card-description">${escapeHtml(cardDescription)}</p>` : ''}
        ${ctaText ? `<div class="ocms-next-steps__card-link">
          <span>${escapeHtml(ctaText)}</span>
          <svg class="ocms-next-steps__card-arrow" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 12L12 4M12 4H5M12 4V11" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </div>` : ''}
      </a>`;
    })
    .join('\n');

  const contentHtml = `${eyebrow || heading || description ? `<div class="ocms-next-steps__intro">
    ${eyebrow ? `<div class="ocms-feature-eyebrow ocms-next-steps__eyebrow">${escapeHtml(eyebrow)}</div>` : ''}
    ${heading ? `<div class="ocms-next-steps__heading">${escapeHtml(heading)}</div>` : ''}
    ${description ? `<p class="ocms-next-steps__description">${escapeHtml(description)}</p>` : ''}
  </div>` : ''}
  <div class="ocms-next-steps__grid${animationClass}">
    ${cardsHtml}
  </div>`;

  // stickyReveal — opt-in, a LOOK property like animation (never read
  // from ctx.data, same reasoning as animationClass above). See
  // nextStepsGridCSS's own "Sticky-reveal variant" comment for the full
  // mechanism and the math behind the 37/44/63 numbers — mirrors
  // text-cta's own two-panel sticky-pin crossfade (the homepage's third
  // section) with a single panel instead of two, revealing immediately
  // on lock per Max's own explicit answer to this question.
  const stickyReveal = ctx.props.stickyReveal === true;
  if (!stickyReveal) {
    return `<section class="ocms-next-steps${safeBg ? ' ocms-next-steps--has-bg' : ''}"${style}>
  ${safeBg ? '<div class="ocms-next-steps__bg-overlay"></div>' : ''}
  ${contentHtml}
</section>`;
  }

  const uid = Math.random().toString(36).slice(2, 8);
  const cls = `ocms-ns-${uid}`;
  const tl = `--ns-tl-${uid}`;
  const styleAttrParts = [`view-timeline: ${tl} block`];
  if (safeBg) styleAttrParts.push(`--ocms-next-steps-bg: url('${safeBg}')`);
  const stickyStyle = ` style="${styleAttrParts.join('; ')}"`;

  const inlineCSS = [
    // entry 0% -> entry 100% (was cover 37% -> cover 49%) — Max,
    // 2026-10-01: "I'd like the animation to start as soon as the
    // section appears." See nextStepsGridCSS's own "REVEAL TIMING"
    // comment for the full geometry/rationale.
    `@media (min-width: 701px) { .${cls} .ocms-next-steps__panel { animation: ocms-ns-panel-in linear both; animation-timeline: ${tl}; animation-range: entry 0% entry 100%; } }`,
    `@supports not (animation-timeline: view()) { .${cls} .ocms-next-steps__panel { opacity: 1; transform: none; } }`,
    // Same timeline + same entry-phase range as .panel above, so the
    // background photo's own "corners grow out to the edges" animation
    // (see .ocms-next-steps__bg's own comment) plays in lockstep with
    // the card content, not on a separate schedule.
    `@media (min-width: 701px) { .${cls} .ocms-next-steps__bg { animation: ocms-ns-bg-grow linear both; animation-timeline: ${tl}; animation-range: entry 0% entry 100%; } }`,
  ].join('\n');

  return `<style>${inlineCSS}</style>
<section class="ocms-next-steps ocms-next-steps--sticky-reveal ${cls}"${stickyStyle}>
  <div class="ocms-next-steps__sticky">
    <div class="ocms-next-steps__bg"></div>
    <div class="ocms-next-steps__panel">
      ${contentHtml}
    </div>
  </div>
</section>`;
}

registerSection(
  {
    id: 'next-steps-grid',
    name: 'Next Steps Grid',
    description: '2x2 grid of 4 "what would you like to do next" CTA cards, one highlighted with a solid inverted fill as the primary action. Each card: small eyebrow label, bold title, short description, bottom link+arrow row. Modeled on focuspipe.com\'s own portfolio card grid, re-themed to this site\'s cream/charcoal palette. stickyReveal:true opts into a single-panel sticky-pin scroll reveal instead of the plain static layout. An inquiry object (locations, submitText, returnPath, ...) shows the availability inquiry form instead of the cards.',
    category: 'content',
    expectedDataSource: 'static',
    requiredProps: ['items'],
    optionalProps: ['eyebrow', 'heading', 'description', 'animation', 'backgroundUrl', 'backgroundAssetId', 'stickyReveal', 'inquiry'],
  },
  renderNextStepsGrid,
  themedCss(palette => inquiryFormCSS + nextStepsGridCSS(palette)),
);
