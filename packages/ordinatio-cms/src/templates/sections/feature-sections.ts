// ===========================================
// CMS TEMPLATES — REFERENCE DESIGN SECTIONS
// ===========================================
// Faithful CSS recreation of the reference design
// visual effects. Each JS animation has been
// analyzed and translated to its CSS equivalent.
//
// Source analysis: the reference effects analysis
// Extracted CSS: the reference CSS capture
// Extracted HTML: the reference HTML capture
// ===========================================

import type { SectionContext, SectionMeta } from '../types';
import { sanitizeBodyHtml, sanitizeInlineSvg } from '../sanitize-body-html';
import { registerSection, themedCss } from './types';
import { escapeHtml, sanitizeCssUrl, sanitizeHref, safeHref } from '../image-utils';
import { sanitizeRichText } from '../sanitize-rich-text';
import { PRODUCT_GRID_LAYOUT } from './product-grid/layout';
import { generateLayoutCSS as generateProductGridLayoutCSS } from './product-grid/css';
import { generateLineRevealCSS } from './shared/line-reveal/css';
import { TEXT_CTA_REVEAL } from './text-cta/reveal';
import { FEATURED_PROJECTS_REVEAL } from './featured-projects/reveal';
import { FINAL_CTA_REVEAL } from './final-cta/reveal';
import { SHOWROOM_CHOREOGRAPHY } from './showroom-banner/choreography';
import { generateShowroomCSS } from './showroom-banner/css';
import { DUO_PARALLAX } from './duo-images/parallax';
import { generateDuoCSS } from './duo-images/css';
import { TEXT_HEADER_REVEAL } from './text-header/reveal';
import { resolveAnimationClass } from './shared/entrance-animation/resolve';
import { renderFaqAskWidget } from './shared/faq-ask-widget/render';

// ===========================================
// CSS — Faithful recreation of the reference design
// ===========================================
// Design tokens extracted from the reference design:
//   --cream: rgb(243, 240, 236)
//   --grey: rgb(33, 35, 37)
//   Eyebrow: 12.6px/600/uppercase/0.1em spacing
//   Heading: 57.6px/400/-0.03em
//   Button: 10.8px/500/uppercase/0.08em spacing
//   Body: 16.2px/400
//   Section margin: 15rem (240px) desktop, 8rem mobile
//   Eyebrow diamond: 0.6rem rotated 45deg square before text
// ===========================================

// Exported so test harnesses (compare.mjs, verify-scroll.mjs) can
// render sections with the fully-resolved CSS — including the
// template-literal interpolations (generateDuoCSS, line-reveal, etc.)
// that a naive regex extraction would miss. A silent miss here was
// caught on 2026-04-21: compare-ours was rendering without scroll
// animations for weeks because the harness grepped the source file
// and kept the unresolved `${generate…}` interpolations.
export const buildFeatureCSS = themedCss(({ brand }) => `
/* ============================================
   REFERENCE DESIGN FOUNDATION
   ============================================ */

/* Color tokens */
.ocms-feature { --feature-cream: rgb(243, 240, 236); --feature-grey: rgb(33, 35, 37); }

/* Page-level background — eliminates white bleed behind cream sections */
body { margin: 0; background: rgb(243, 240, 236); }
.ocms-feature { background: rgb(243, 240, 236); }

/* ============================================
   CORE ANIMATION: Line-mask text reveal
   ============================================
   JS: Each line of text wraps in .line-mask (overflow:clip)
   with .line child starting at translateY(200%) → translateY(0%)
   CSS: animation-timeline:view() on the parent heading,
   each line gets staggered animation-range */

@keyframes ocms-line-reveal {
  from { transform: translateY(200%); }
  to { transform: translateY(0%); }
}

/* LINE-MASK REVEAL — structural primitives.
   Each section using line-reveal provides its own spec (see its
   sibling reveal.ts file) and calls generateLineRevealCSS on it.
   The spec owns the view-timeline name + animation-range stagger;
   this block just defines the mask geometry and the reveal
   keyframe. translateY(200%) matches the reference design's dramatic sweep. */
.ocms-line-mask {
  overflow: clip; display: block;
  position: relative;
}
.ocms-line-mask .ocms-line {
  display: block; position: relative;
  transform: translateY(200%);
  animation: ocms-line-reveal ease-out both;
}

@supports not (animation-timeline: view()) {
  .ocms-line-mask .ocms-line { animation: none; transform: none; }
}

/* ============================================
   CORE ANIMATION: Fade up
   ============================================
   Task #103: renamed the keyframe from ocms-fade-up to ocms-feature-anim-fade.
   critical-css.ts's BASE_CSS defines its OWN, differently-valued keyframes
   rule under the identical name "ocms-fade-up" (translateY(32px), used by
   resolveAnimationClass's generic '.ocms-fade-up' class) and
   buildCriticalCSS always concatenates BASE_CSS before this file's
   sectionCSS — so on any page mixing a resolveAnimationClass-driven section
   with a reference design section, the two identically-named keyframes-at-rules
   collided and this file's translateY(30px) version silently won (the last
   keyframes-at-rule declared for a given name replaces prior ones of the
   same name), corrupting every resolveAnimationClass 'fade-up' render on
   that page. Renaming this file's local keyframe removes the collision
   without touching the .ocms-anim-fade class name itself (used across many
   render functions in this file) or resolveAnimationClass's own class.
   (Note for automation.test.ts's orphan-keyframes scan, which does a plain
   text regex for an at-sign-prefixed keyframes token immediately followed
   by an identifier, across this whole file: that exact token sequence is
   deliberately avoided above — this is prose about the OLD, no-longer-
   declared name, not a real declaration, and writing it the naive way
   produced two false "orphaned keyframes" findings, ocms-fade-up and
   rules, confirmed via a standalone repro of that test's own regex
   against this file.) */
@keyframes ocms-feature-anim-fade {
  from { opacity: 0; transform: translateY(30px); }
  to { opacity: 1; transform: translateY(0); }
}
.ocms-anim-fade {
  animation: ocms-feature-anim-fade ease-out both;
  animation-timeline: view();
  animation-range: entry 0% entry 40%;
}
@supports not (animation-timeline: view()) {
  .ocms-anim-fade { animation: none; opacity: 1; transform: none; }
}

/* ============================================
   SHARED: Eyebrow title (diamond + text)
   ============================================
   the reference design: .base-title with rotated square ::before
   12.6px, weight 600, uppercase, 0.1em spacing */
.ocms-feature-eyebrow {
  display: flex; align-items: center;
  font-size: 12.6px; font-weight: 600;
  text-transform: uppercase; letter-spacing: 0.1em;
  line-height: 1.3;
}
.ocms-feature-eyebrow::before {
  content: ''; display: block;
  width: 0.6rem; height: 0.6rem;
  background: currentColor;
  transform: rotate(45deg) translateY(-0.2rem);
  margin-right: 1.2rem;
  flex-shrink: 0;
}

/* ============================================
   SHARED: Large heading
   ============================================
   the reference design: .base-heading
   57.6px, weight 400, letter-spacing -0.03em */
.ocms-feature-heading {
  font-size: clamp(32px, 4vw, 57.6px);
  font-weight: 400; line-height: 1.05;
  letter-spacing: -0.03em;
}

/* ============================================
   SHARED: Button
   ============================================
   the reference design: .base-button
   10.8px, weight 500, uppercase, 0.08em, bordered */
.ocms-feature-btn {
  display: inline-flex; align-items: center; gap: 8px;
  font-size: 10.8px; font-weight: 500;
  text-transform: uppercase; letter-spacing: 0.08em;
  line-height: 1rem; text-decoration: none;
  color: inherit; padding: 1.2rem 2rem;
  border: 1px solid currentColor;
  transition: background 0.4s cubic-bezier(0.4, 0, 0, 1), color 0.4s cubic-bezier(0.4, 0, 0, 1);
}
.ocms-feature-btn:hover {
  background: var(--feature-grey, rgb(33,35,37));
  color: var(--feature-cream, rgb(243,240,236));
  text-decoration: none;
}
.ocms-feature-btn--filled {
  background: rgb(11, 16, 18);
  color: #fff;
  padding: 13.5px 21.6px;
}
.ocms-feature-btn--filled:hover {
  background: transparent;
  color: rgb(11, 16, 18);
}
.ocms-feature-btn--white { color: #fff; border-color: rgba(255,255,255,0.3); }
.ocms-feature-btn--white:hover { background: #fff; color: var(--feature-grey, rgb(33,35,37)); }

/* ============================================
   SECTION 1: Text CTA
   ============================================
   the reference design: .text-cta
   margin: 15rem 0 (desktop), 8rem 0 (mobile)
   Centered heading with line-mask reveal
   Eyebrow centered above */
/* the reference design text-cta: INTENTIONALLY SMALL (37.5vh)
   Not a destination — a transition. Encourages continued scrolling.
   margin: 135px (15rem) top/bottom. NO min-height. */
.ocms-text-cta {
  margin: 135px 0;
  padding: 0 2.5rem;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
  /* NO min-height — section is deliberately compact */
}
/* Line-mask reveal: timing lives in text-cta/reveal.ts. */
${generateLineRevealCSS(TEXT_CTA_REVEAL)}
.ocms-text-cta__inner {
  max-width: 1200px; margin: 0 auto;
  text-align: center;
}
.ocms-text-cta__eyebrow {
  justify-content: center; margin-bottom: 2rem;
  color: color-mix(in srgb, currentColor 50%, transparent);
}
.ocms-text-cta__heading {
  max-width: 905px; margin: 0 auto;
  /* Line-mask containers get the reveal animation */
}
.ocms-text-cta__heading .ocms-line-mask {
  height: 76px; /* Exact reference line height */
}
.ocms-text-cta__btn {
  margin-top: 3rem;
}
@media (max-width: 600px) {
  .ocms-text-cta { margin: 80px 0; }
  .ocms-text-cta__heading .ocms-line-mask { height: auto; }
}
/* ── Multi-panel variant (heading2 present) ───────────────── */
.ocms-text-cta--multi {
  margin: 0;
  height: 200vh; height: 200svh;
  position: relative;
}
.ocms-text-cta--multi .ocms-text-cta__sticky {
  position: sticky;
  top: 0;
  height: 100vh; height: 100dvh;
  display: flex;
  align-items: center;
  /* Task #103: overflow:clip (not hidden) — identical visual clipping of
     the absolutely-positioned panels below, but does NOT establish this
     element as an animation-timeline:view() scroll-container source for
     the .ocms-text-cta__inner descendants that now carry
     resolveAnimationClass's generic entrance class (see
     entrance-animation/resolve.ts + Task #102's hero.ts overflow:hidden
     postmortem, memory: overflow_hidden_breaks_scroll_timeline). */
  overflow: clip;
}
.ocms-text-cta__panel {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  background: var(--feature-cream, rgb(243,240,236));
  padding: 0 2.5rem;
}
.ocms-text-cta__panel--2 {
  opacity: 0;
  /* animation-timeline + animation-range set per-instance in inline <style> */
}
@keyframes ocms-tc-panel-in {
  from { opacity: 0; transform: translateY(22px); }
  to   { opacity: 1; transform: translateY(0); }
}
@supports not (animation-timeline: view()) {
  /* animation: ocms-tc-panel-in — referenced per-instance in inline <style> */
  .ocms-text-cta__panel--1 { display: none; }
  .ocms-text-cta__panel--2 { opacity: 1; transform: none; }
}
@media (max-width: 600px) {
  .ocms-text-cta--multi { height: 180vh; height: 180svh; }
}

/* ============================================
   SECTION 2: Product Grid
   ============================================
   Inspired by the reference design .product-collection.
   8-card clustered mosaic in 24-column grid.
   No parallax — tight clustering prohibits it.
   3 CSS grid rows via auto-placement:
     Row 1: items 1(7-14), 2(19-24), 3(1-6)
     Row 2: items 4(14-19), 5(8-13), 6(1-5), 7(20-24)
     Row 3: item 8(10-15)
   Cards spread evenly across columns. Margin-top creates
   cascading diagonal flow. Content text positioned beside
   item 1. All cards: aspect-ratio 500/617, white titles.
   Hover: images scale(1.098) within overflow:hidden. */
/* All px→vw 2026-09-16 (1470px reference, matching product-grid/layout.ts's
   MEASUREMENT_VIEWPORT_WIDTH) — unit consistency fix, see that file's
   top-level doc comment for why vw was chosen over vh for this section. */
.ocms-product-grid {
  margin: 9.184vw 0;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-product-grid__inner {
  position: relative;
  margin: 0 2.449vw;
  padding-top: 1.224vw;
}
/* Eyebrow — top-left corner */
.ocms-product-grid__eyebrow { margin-bottom: 0; }
/* Content text — absolutely positioned to the right of item 1 */
/* right: 11.769vw (173px) compensates for the 2.449vw (36px) inner margin
   so content sits at same viewport position as the reference design (right: 209px
   relative to full-width container) */
/* z-index derived from PRODUCT_GRID_LAYOUT.cards.length (2026-09-18 fix) —
   the per-card z-index scheme added below (generateProductGridLayoutCSS,
   "z-index descends by document order") assigns every card a positive
   z-index up to cards.length, which put this block's own hardcoded value
   of 2 BELOW 10 of the 12 shipped cards the moment that scheme landed — a real
   regression from the pre-existing invariant Card1's own comment above
   documents ("the CTA button itself stays clickable/legible either way
   (its own opaque background + z-index win)"), caught during WorldClass
   review, not live. Deriving this from cards.length instead of a bare
   literal keeps it correct as the card count changes, rather than
   silently re-breaking the next time a card is added. */
.ocms-product-grid__content {
  position: absolute;
  top: 13.469vw; right: 11.769vw;
  width: 18.435vw;
  z-index: ${PRODUCT_GRID_LAYOUT.cards.length + 1};
}
.ocms-product-grid__desc {
  font-size: 1.102vw; font-weight: 400; line-height: 1.3;
  margin-bottom: 1.224vw;
}
.ocms-product-grid__desc strong { font-weight: 700; }
/* 24-column grid */
.ocms-product-grid__grid {
  display: grid;
  grid-template-columns: repeat(24, 1fr);
  column-gap: 1.224vw;
  padding-top: 4.898vw;
}
/* All items: shared base */
.ocms-product-grid__item {
  position: relative; overflow: hidden;
  display: flex; align-items: center; justify-content: center;
  aspect-ratio: 500 / 617;
  text-decoration: none;
  cursor: pointer;
}
/* Card placement + parallax: generated from product-grid/layout.ts.
   Source of truth is the typed spec; constraints are enforced by
   product-grid/layout.test.ts (fails loudly if a change would overlap).
   Also emits an explicit per-card z-index (2026-09-17, Max: "you have
   to change the z-index on the cards. that's the real fix") — see that
   generator's own doc comment for the full explanation of why this is
   the correct fix (not a title-position nudge, tried and reverted the
   same session). */
${generateProductGridLayoutCSS(PRODUCT_GRID_LAYOUT)}
/* Images */
.ocms-product-grid__item img {
  width: 100%; height: 100%; object-fit: cover; display: block;
  will-change: transform;
  transition: transform 0.6s cubic-bezier(0.16, 1, 0.3, 1);
}
.ocms-product-grid__item:hover img { transform: scale(1.098); }
/* Titles — centered absolutely over their OWN card's image, at the
   plain, original position (2026-09-17, Max: "put the 'custom chairs'
   text back where it was suppose to be"). Legible against a LATER,
   deliberately-overlapping card's photo purely because that card's own
   z-index (see generateLayoutCSS above) now outranks it — not because
   the title itself does anything special. */
.ocms-product-grid__item-title {
  position: absolute;
  inset: 0; display: flex; align-items: center; justify-content: center;
  font-size: 2.449vw; font-weight: 400;
  letter-spacing: -0.02em; line-height: 1;
  color: #fff; z-index: 1;
  pointer-events: none;
  /* Center-justify multi-line titles (Max, 2026-09-16) — text-align, not
     just the flex centering above, which only centers the whole box, not
     each wrapped line relative to the others. white-space:pre-line lets
     a literal \n in an item's title force a specific 2-line break (used
     by Custom Shoes/Custom Shirts) while still wrapping normally for
     titles with no \n. */
  text-align: center;
  white-space: pre-line;
}
/* Mobile: 2-column simplified grid. px→vw 2026-09-16, 375px reference
   (a standard mobile-width baseline — distinct from the desktop rules'
   1470px reference, since this block only ever renders under a 600px
   viewport) — same unit-consistency fix as the desktop rules above. */
@media (max-width: 600px) {
  .ocms-product-grid { margin: 21.333vw 0; }
  .ocms-product-grid__inner { margin: 0 5.333vw; }
  .ocms-product-grid__content {
    position: relative; top: auto; right: auto;
    width: 100%; margin: 4.267vw 0 8.533vw;
  }
  .ocms-product-grid__desc { margin-bottom: 6.4vw; font-size: 3.84vw; }
  .ocms-product-grid__grid {
    grid-template-columns: repeat(2, 1fr);
    gap: 3.2vw;
  }
  .ocms-product-grid__item {
    grid-column: auto !important;
    margin-top: 0 !important;
    animation: none !important;
    transform: none !important;
    z-index: auto !important;
  }
  .ocms-product-grid__item:nth-child(even) { margin-top: 8vw !important; }
  .ocms-product-grid__item:nth-child(odd):not(:first-child) { margin-top: -8vw !important; }
  .ocms-product-grid__item-title { font-size: 6.4vw; }
}

/* ============================================
   SECTION 3: Banner Showroom
   ============================================
   the reference design: .banner-showroom
   200svh height (desktop), sticky container at top.
   Media starts at scale(0.55)/opacity(0.7) → scale(1)/opacity(0.3).
   Border line draws scaleX(0) → scaleX(1) from center.
   Columns slide inward from ±58.5px.
   Text reveals via line-mask.
   Dark bg: rgb(33,35,37).
   Animations driven by section's named view-timeline. */
.ocms-showroom {
  height: 300vh; height: 300svh;
  background: var(--feature-grey, rgb(33,35,37));
  color: #fff; position: relative;
  padding-top: 36px;
}
/* Choreography: view-timeline + 5 animations generated from spec.
   Tunable parameters in showroom-banner/choreography.ts. */
${generateShowroomCSS(SHOWROOM_CHOREOGRAPHY)}
/* Eyebrow — top of section with border-top separator */
.ocms-showroom__eyebrow {
  color: rgba(255,255,255,0.4);
  margin: 0 36px;
  padding-top: 18px;
  border-top: 1px solid rgba(255,255,255,0.2);
}
/* Sticky container — pins for 100vh while section scrolls */
.ocms-showroom__sticky {
  position: sticky; top: 0;
  height: 100vh; height: 100svh;
  display: flex; align-items: center; justify-content: center;
}
/* Border line — geometry only; animation declared in generated CSS above. */
.ocms-showroom__border {
  position: absolute;
  left: 36px; right: 36px;
  height: 1px;
  background: rgba(255,255,255,0.2);
  margin-top: -180px;
  transform: scaleX(0);
  transform-origin: center;
}
/* Content overlay — text columns over media */
.ocms-showroom__content {
  position: relative; z-index: 1;
  display: flex; justify-content: space-between;
  width: 100%;
  margin: 0 36px;
}
/* Left column — heading; slide animation declared above. */
.ocms-showroom__col-left { width: 405px; }
/* Right column — details + CTA. */
.ocms-showroom__col-right { text-align: right; }
/* Heading geometry; line-mask animation declared above. */
.ocms-showroom__heading {
  font-size: 36px; font-weight: 400;
  line-height: 1; letter-spacing: -0.02em;
  width: 405px; margin: 9px 0;
}
.ocms-showroom__heading .ocms-line-mask {
  margin: -18px 0; padding: 9px 0;
}
/* Details label */
.ocms-showroom__details-label {
  font-size: 10.8px; font-weight: 500;
  text-transform: uppercase; letter-spacing: 0.08em;
  line-height: 1.3;
  margin-bottom: 7.2px;
}
/* Details text */
.ocms-showroom__details {
  font-size: 14.4px; font-weight: 400; line-height: 1.3;
  color: rgba(255,255,255,0.8);
}
/* CTA button — frosted effect */
.ocms-showroom__btn {
  margin-top: 18px; margin-left: auto;
}
.ocms-showroom__btn .ocms-feature-btn {
  background: linear-gradient(rgba(255,255,255,0.15), rgba(255,255,255,0.2));
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  border: none; color: #fff;
}
.ocms-showroom__btn .ocms-feature-btn:hover {
  background: rgba(255,255,255,0.3);
  color: #fff;
}
/* Media — geometry only; scale+opacity animation declared above. */
.ocms-showroom__media {
  position: absolute; inset: 0;
  z-index: 0; pointer-events: none;
  transform: scale(0.55); opacity: 0;
}
.ocms-showroom__media img,
.ocms-showroom__media video {
  width: 100%; height: 100%; object-fit: cover;
  position: absolute; inset: 0;
}
/* Mobile: collapse to single screen, no animations */
@media (max-width: 600px) {
  .ocms-showroom { height: 100vh; height: 100svh; padding-top: 27px; }
  .ocms-showroom__eyebrow { margin: 0 20px; }
  .ocms-showroom__sticky { position: relative; }
  .ocms-showroom__border { display: none; }
  .ocms-showroom__content { flex-direction: column; gap: 24px; margin: 0 20px; }
  .ocms-showroom__col-left { width: 100%; animation: none; transform: none; }
  .ocms-showroom__col-right { text-align: left; animation: none; transform: none; }
  .ocms-showroom__heading { width: 100%; font-size: 28px; }
  .ocms-showroom__media { animation: none; transform: scale(1); opacity: 0.5; }
}

/* ============================================
   SECTION 4: Duo Images
   ============================================
   the reference design: .assets-duo
   24-column grid: left 8 cols (smaller), right 12 cols (taller).
   Only the shorter (left) image gets parallax — translateY(0→300px).
   No hover, no borders, no shadows. Raw photographic rectangles.
   margin: 36px 0 (desktop), 27px 0 (mobile). */
.ocms-duo {
  margin: 36px 0;
  background: var(--feature-cream, rgb(243,240,236));
}
.ocms-duo__inner {
  display: grid;
  grid-template-columns: repeat(24, 1fr);
  column-gap: 18px; row-gap: 18px;
  margin: 0 36px;
  align-items: flex-start;
}
/* Both images share the reference design's natural photo aspect (1600:2074 ≈
   0.77 portrait) so heights scale proportionally with grid cell width. */
.ocms-duo__img {
  aspect-ratio: 1600 / 2074;
}
.ocms-duo__img img {
  width: 100%; height: 100%; display: block; object-fit: cover;
}
/* Left image: 8 columns (5-13), top-aligned with right image at rest.
   During scroll, the parallax animation pulls it down relative to
   natural scroll (see ./duo-images/css.ts for the keyframes) so
   it appears to sink into the right image's frame as you pass.
   NO margin-top at rest — that offset is scroll-driven, not static. */
.ocms-duo__img:first-child {
  grid-column: 5 / 13;
}
/* Right image: 12 columns (13-25), taller and flush with section top. */
.ocms-duo__img:last-child { grid-column: 13 / 25; }
/* Parallax: which image + amplitude lives in duo-images/parallax.ts. */
${generateDuoCSS(DUO_PARALLAX)}
@media (max-width: 600px) {
  .ocms-duo { margin: 27px 0; }
  .ocms-duo__inner {
    display: flex; gap: 15px; margin: 0 20px;
  }
  .ocms-duo__img:first-child { width: 40%; animation: none; transform: none; }
  .ocms-duo__img:last-child { width: 60%; }
}

/* ============================================
   SECTION 5: Client Story
   ============================================
   the reference design: .reviews
   24-column grid. Quote spans cols 7-23 (16 of 24).
   Photo: absolute top-left, portrait 173:213, grayscale.
   Quote: 57.6px/400/-0.03em with line-mask reveal.
   Section has border-top, eyebrow, counter.
   margin: 135px 0 (desktop), 72px 0 (mobile). */
/* The reference design .reviews: scroll-driven sticky carousel.
   Section height = (N+1)*100vh (set inline by renderer).
   Sticky inner pins for N*100vh — one viewport per review.
   Each block has a scroll-driven animation-range scoped to its
   window on the section's named view-timeline (set inline).
   No JS, no radio inputs — pure CSS scroll-driven. */
.ocms-client-story {
  position: relative;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
  /* height set inline by renderer: (N+1)*100vh */
}
.ocms-client-story__sticky {
  position: sticky; top: 0;
  height: 100vh; height: 100dvh;
  display: flex; align-items: center;
  /* Task #103: overflow:clip, not hidden — ancestor of
     .ocms-client-story__inner, which now carries resolveAnimationClass's
     generic entrance class; hidden/scroll/auto here would silently
     redirect that class's animation-timeline:view() source away from the
     document (see entrance-animation/resolve.ts + Task #102 postmortem). */
  overflow: clip;
}
.ocms-client-story__inner {
  margin: 0 36px;
  border-top: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  padding-top: 18px;
  position: relative;
  width: 100%;
}
/* Header: eyebrow left, dot indicators right */
.ocms-client-story__header {
  display: flex; justify-content: space-between; align-items: center;
  margin-bottom: 0; min-height: 45px;
}
.ocms-client-story__eyebrow { flex-shrink: 0; }
/* Dot indicators — one per review, scroll-driven via inline CSS */
.ocms-client-story__dots {
  display: flex; gap: 7px; align-items: center;
}
.ocms-client-story__dot {
  width: 5px; height: 5px; border-radius: 50%;
  background: currentColor; opacity: 0.2; flex-shrink: 0;
}
/* Blocks container */
.ocms-client-story__blocks {
  display: grid;
  grid-template-columns: repeat(24, 1fr);
  column-gap: 18px;
  margin-top: 81px;
  position: relative;
  min-height: 516px;
}
/* All blocks overlay the same grid cell; scroll animations reveal each in turn */
.ocms-client-story__block {
  grid-column: 1 / 25; grid-row: 1;
  display: grid;
  grid-template-columns: repeat(24, 1fr);
  column-gap: 18px;
  opacity: 0; transform: translateY(20px);
  /* animation-timeline + animation-range set per-block in inline <style> */
}
/* Scroll-driven keyframes for blocks */
@keyframes ocms-cs-in {
  from  { opacity: 0; transform: translateY(20px); }
  12%   { opacity: 1; transform: translateY(0); }
  88%   { opacity: 1; transform: translateY(0); }
  to    { opacity: 0; transform: translateY(-20px); }
}
/* First block only: longer fade-in (40% of range) so it eases in as section enters */
@keyframes ocms-cs-in-first {
  from  { opacity: 0; transform: translateY(14px); }
  40%   { opacity: 1; transform: translateY(0); }
  88%   { opacity: 1; transform: translateY(0); }
  to    { opacity: 0; transform: translateY(-20px); }
}
/* Last block stays visible after its window (no fade-out) */
@keyframes ocms-cs-in-last {
  from  { opacity: 0; transform: translateY(20px); }
  15%   { opacity: 1; transform: translateY(0); }
  to    { opacity: 1; transform: translateY(0); }
}
/* Scroll-driven keyframes for dots */
@keyframes ocms-cs-dot {
  from { opacity: 0.2; transform: scale(1); }
  12%  { opacity: 1;   transform: scale(1.5); }
  88%  { opacity: 1;   transform: scale(1.5); }
  to   { opacity: 0.2; transform: scale(1); }
}
@keyframes ocms-cs-dot-last {
  from { opacity: 0.2; transform: scale(1); }
  15%  { opacity: 1;   transform: scale(1.5); }
  to   { opacity: 1;   transform: scale(1.5); }
}
/* Browsers without scroll-driven animation: show first block.
   Keyframe refs (used via ternary in renderer):
   animation: ocms-cs-in; animation: ocms-cs-in-first; animation: ocms-cs-in-last; animation: ocms-cs-dot; */
@supports not (animation-timeline: view()) {
  .ocms-client-story__block:first-child { opacity: 1; transform: none; }
  .ocms-client-story__dot:first-child { opacity: 1; transform: scale(1.5); }
}
/* Photo: left of quote, grayscale portrait */
.ocms-client-story__photo {
  grid-column: 1 / 6;
  width: 156px; overflow: hidden;
}
.ocms-client-story__photo img {
  width: 100%; display: block;
  aspect-ratio: 173 / 213;
  object-fit: cover;
  filter: grayscale(100%);
}
/* Quote: spans columns 6-23, opens with a large quote-mark glyph */
.ocms-client-story__quote {
  grid-column: 6 / 24;
  font-size: clamp(32px, 4vw, 57.6px);
  font-weight: 400; line-height: 1;
  letter-spacing: -0.03em;
  margin: 9px 0; position: relative;
}
.ocms-client-story__quote-mark {
  color: color-mix(in srgb, currentColor 40%, transparent);
  margin-right: 9px; display: inline-block;
  font-size: 0.85em; line-height: 1; vertical-align: baseline;
}
.ocms-client-story__quote .ocms-line-mask { margin: -18px 0; padding: 9px 0; }
/* Author: below quote, same column range */
.ocms-client-story__author {
  grid-column: 6 / 24;
  margin-top: 63px;
  display: flex; flex-direction: column; gap: 5.4px;
}
.ocms-client-story__name { font-size: 21.6px; font-weight: 400; line-height: 1.2; }
.ocms-client-story__role {
  font-size: 10.8px; font-weight: 500;
  text-transform: uppercase; letter-spacing: 0.08em;
  color: color-mix(in srgb, currentColor 60%, transparent);
}
/* Mobile: unpin sticky, stack all reviews */
@media (max-width: 600px) {
  .ocms-client-story { height: auto !important; padding: 72px 0; }
  .ocms-client-story__sticky { position: relative; height: auto; overflow: visible; display: block; }
  .ocms-client-story__inner { margin: 0 20px; }
  .ocms-client-story__dots { display: none; }
  .ocms-client-story__blocks { display: flex; flex-direction: column; gap: 72px; margin-top: 45px; min-height: auto; }
  .ocms-client-story__block { display: flex; flex-direction: column; grid-row: unset; opacity: 1 !important; transform: none !important; animation: none !important; }
  .ocms-client-story__photo { grid-column: unset; width: 53px; margin: 0 0 18px 0; }
  .ocms-client-story__quote { font-size: 32px; letter-spacing: -0.02em; grid-column: unset; }
  .ocms-client-story__author { margin-top: 45px; }
}

/* ============================================
   SECTION 5.5: Featured Projects
   ============================================
   the reference design: .featured-projects
   Two-column header (eyebrow left, heading+CTA right in 24-col grid).
   Below: 4 project rows with title | pills | arrow, each 70px tall,
   1px bottom-border rgba(0,0,0,0.1).
   Portrait preview image fades in on hover (opacity 0→1, 0.3s ease-out).
   margin: 36px top, 135px bottom (desktop); 54px/80px (mobile). */
.ocms-featured-projects {
  margin: 36px 0 135px;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
}
/* Line-mask reveal: timing lives in featured-projects/reveal.ts. */
${generateLineRevealCSS(FEATURED_PROJECTS_REVEAL)}
.ocms-featured-projects__inner {
  margin: 0 36px;
  border-top: 1px solid color-mix(in srgb, currentColor 10%, transparent);
  padding-top: 18px;
  position: relative;
}
/* Header: 24-col grid — eyebrow cols 1-10, content cols 11-25 */
.ocms-featured-projects__header {
  display: grid;
  grid-template-columns: repeat(24, 1fr);
  column-gap: 18px;
  align-items: start;
}
.ocms-featured-projects__eyebrow {
  grid-column: 1 / 10;
  color: color-mix(in srgb, currentColor 50%, transparent);
}
.ocms-featured-projects__content {
  grid-column: 10 / 25;
}
.ocms-featured-projects__heading {
  /* Re-uses .ocms-feature-heading for base typography.
     line-height 1.0 = 57.6px per line; we allow 2 lines. */
}
/* Heading sits directly above the CTA — don't use the negative-margin
   trick that other feature headings use; that would pull the button up
   into the heading's descenders. Let the line-masks flow naturally
   with a small padding to give descenders room below the baseline. */
.ocms-featured-projects__heading .ocms-line-mask {
  padding-bottom: 4px;
  padding-top: 2px;
}
.ocms-featured-projects__cta {
  display: inline-flex; align-items: center; gap: 9px;
  margin-top: 18px;
}
.ocms-featured-projects__cta .ocms-feature-btn--filled {
  padding: 13.5px 21.6px;
}
/* Arrow glyph inside CTA */
.ocms-featured-projects__arrow-icon {
  width: 14px; height: 11px;
  flex-shrink: 0;
  display: inline-block;
}
/* Rows wrapper */
.ocms-featured-projects__rows {
  margin-top: 108px;
  position: relative;
}
/* Each project row — 24-col grid: title (1-8) | pills (10-23) | arrow (24-25) */
.ocms-featured-projects__row {
  display: grid;
  grid-template-columns: repeat(24, 1fr);
  column-gap: 18px;
  align-items: center;
  padding: 21.6px 0;
  border-bottom: 1px solid color-mix(in srgb, currentColor 10%, transparent);
  text-decoration: none;
  color: inherit;
  position: relative;
  min-height: 70px;
  box-sizing: border-box;
}
.ocms-featured-projects__row-title {
  grid-column: 1 / 9;
  font-size: 21.6px; font-weight: 400;
  line-height: 1.2; margin: 0;
}
.ocms-featured-projects__row-tags {
  grid-column: 9 / 24;
  display: flex; flex-wrap: wrap; gap: 9px;
}
.ocms-featured-projects__tag {
  font-size: 10.8px; font-weight: 500;
  text-transform: uppercase; letter-spacing: 0.08em;
  padding: 4.5px 9px;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  border-radius: 18px;
  line-height: 1.3;
  white-space: nowrap;
}
.ocms-featured-projects__row-arrow {
  grid-column: 24 / 25;
  justify-self: end;
  width: 15px; height: 11px;
  display: inline-block;
  color: inherit;
}
/* Hover preview image — absolute, fades in on row hover.
   Measured from the reference design: top 8px relative to row, left 231px
   from container (= 267 viewport - 36 container margin),
   width 212 × aspect-ratio 236/296. Image extends ~200px below the
   row, overlapping subsequent rows above them via z-index: 1. */
.ocms-featured-projects__preview {
  position: absolute;
  top: 8px;
  left: 231px;
  width: 212px;
  aspect-ratio: 236 / 296;
  opacity: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 1;
  transition: opacity 0.3s ease-out;
}
.ocms-featured-projects__preview img {
  width: 100%; height: 100%; object-fit: cover; display: block;
}
.ocms-featured-projects__row:hover .ocms-featured-projects__preview {
  opacity: 1;
}
/* Mobile */
@media (max-width: 900px) {
  .ocms-featured-projects__header {
    display: block;
  }
  .ocms-featured-projects__eyebrow {
    margin-bottom: 36px;
  }
}
@media (max-width: 600px) {
  .ocms-featured-projects { margin: 27px 0 80px; }
  .ocms-featured-projects__inner { margin: 0 20px; }
  .ocms-featured-projects__rows { margin-top: 54px; }
  .ocms-featured-projects__row {
    display: block; padding: 18px 0;
  }
  .ocms-featured-projects__row-title {
    margin-bottom: 9px; font-size: 18px;
  }
  .ocms-featured-projects__row-tags { gap: 6px; }
  .ocms-featured-projects__tag { font-size: 9.6px; padding: 3.6px 7.2px; }
  .ocms-featured-projects__row-arrow { display: none; }
  .ocms-featured-projects__preview { display: none; }
}

/* ============================================
   SECTION 6: Final CTA
   ============================================
   the reference design: .banner-cta
   Bordered container, left-aligned content (~44% width).
   162px vertical padding. Line-mask heading reveal.
   Two inline buttons: primary filled + secondary ghost.
   margin: 135px 0 (desktop), 72px 0 (mobile). */
.ocms-final-cta {
  margin: 135px 0;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
}
/* Line-mask reveal: timing lives in final-cta/reveal.ts. */
${generateLineRevealCSS(FINAL_CTA_REVEAL)}
.ocms-final-cta__inner {
  margin: 0 36px;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  padding: 162px 36px;
  position: relative;
  overflow: hidden;
}
.ocms-final-cta__eyebrow {
  color: color-mix(in srgb, currentColor 50%, transparent);
  margin-bottom: 27px;
}
.ocms-final-cta__heading {
  max-width: 44%;
}
.ocms-final-cta__heading .ocms-line-mask {
  margin: -18px 0; padding: 9px 0;
}
.ocms-final-cta__actions {
  display: flex; gap: 12px; margin-top: 36px;
}
/* Optional right-side decorative SVG (matches the reference design's
   banner-cta-svg line art). Pure stroke; scales to the right half
   of the container. Hidden when empty. */
.ocms-final-cta__decoration {
  position: absolute;
  right: 0; top: 0; bottom: 0;
  width: 35%;
  pointer-events: none;
  display: flex;
  align-items: stretch;
  justify-content: flex-end;
  color: color-mix(in srgb, currentColor 25%, transparent);
}
.ocms-final-cta__decoration svg {
  height: 100%;
  width: auto;
  display: block;
}
@media (max-width: 900px) {
  .ocms-final-cta__decoration { display: none; }
}
@media (max-width: 600px) {
  .ocms-final-cta { margin: 72px 0; }
  .ocms-final-cta__inner {
    margin: 0 20px; padding: 80px 20px;
    border-left: none; border-right: none;
  }
  .ocms-final-cta__heading { max-width: 100%; }
  .ocms-final-cta__heading .ocms-line-mask { margin: 0; padding: 0; }
}

/* ============================================
   SECTION 18: Image Slide (two images, second slides over first)
   ============================================
   Sticky section: first image is visible on entry, then a second
   image slides in from the right as the user scrolls, covering it.
   Animation range wired per-instance via inline <style>. */
.ocms-image-slide {
  position: relative;
  height: 400vh; height: 400svh;
}
.ocms-image-slide__sticky {
  position: sticky;
  top: 0;
  height: 100vh; height: 100dvh;
  overflow: hidden;
}
.ocms-image-slide__base,
.ocms-image-slide__over {
  position: absolute;
  inset: 0;
}
.ocms-image-slide__base img,
.ocms-image-slide__over img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
/* Initial transform set per-instance in inline <style> based on direction prop. */
@keyframes ocms-is-slide-right       { from { transform: translate(100%,   0);      } to { transform: translate(0, 0); } }
@keyframes ocms-is-slide-left        { from { transform: translate(-100%,  0);      } to { transform: translate(0, 0); } }
@keyframes ocms-is-slide-down        { from { transform: translate(0,    -100%);    } to { transform: translate(0, 0); } }
@keyframes ocms-is-slide-up          { from { transform: translate(0,     100%);    } to { transform: translate(0, 0); } }
@keyframes ocms-is-slide-top-left    { from { transform: translate(-100%, -100%);   } to { transform: translate(0, 0); } }
@keyframes ocms-is-slide-top-right   { from { transform: translate( 100%, -100%);   } to { transform: translate(0, 0); } }
@keyframes ocms-is-slide-bottom-left { from { transform: translate(-100%,  100%);   } to { transform: translate(0, 0); } }
@keyframes ocms-is-slide-bottom-right{ from { transform: translate( 100%,  100%);   } to { transform: translate(0, 0); } }
/* Heading overlays — base: bottom-left, over: top-right. Both slide in from right. */
.ocms-image-slide__heading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: flex-end;
  justify-content: flex-start;
  padding: 0 36px 72px;
  opacity: 0;
  transform: translateX(58.5px);
  /* animation-timeline + animation-range set per-instance in inline <style> */
}
.ocms-image-slide__heading--over {
  align-items: flex-start;
  justify-content: flex-end;
  padding: 72px 36px 0;
}
.ocms-image-slide__heading h1 {
  margin: 0;
  color: #fff;
  font-size: 36px;
  font-weight: 400;
  line-height: 1;
  letter-spacing: -0.02em;
  text-shadow: 0 2px 32px rgba(0,0,0,0.5);
  max-width: 405px;
}
.ocms-image-slide__heading--over h1 { text-align: right; }
@keyframes ocms-is-heading-slide {
  from { opacity: 0; transform: translateX(58.5px); }
  to   { opacity: 1; transform: translateX(0); }
}
@supports not (animation-timeline: view()) {
  /* Keyframe refs (picked via direction prop in renderer):
     animation: ocms-is-slide-right;        animation: ocms-is-slide-left;
     animation: ocms-is-slide-down;         animation: ocms-is-slide-up;
     animation: ocms-is-slide-top-left;     animation: ocms-is-slide-top-right;
     animation: ocms-is-slide-bottom-left;  animation: ocms-is-slide-bottom-right;
     animation: ocms-is-heading-slide; */
  /* Per-instance @supports fallback in inline <style> handles transform + opacity reset. */
}
@media (max-width: 600px) {
  .ocms-image-slide { height: 300vh; height: 300svh; }
  .ocms-image-slide__heading { padding: 0 20px 40px; }
  .ocms-image-slide__heading--over { padding: 40px 20px 0; }
  .ocms-image-slide__heading h1 { font-size: 28px; }
}

/* ============================================
   SECTION 17: Manifesto (eyebrow + lead para + heading + CTA)
   ============================================
   the reference design: .about-manifesto. Editorial statement pattern —
   short eyebrow, lead paragraph (smaller type), then a large
   heading (thesis statement) with line-mask reveal, and optional
   CTA. Used for mission/values declarations. */
.ocms-manifesto {
  /* Default "cream" variant. The dark variant flips fg/bg via
     .ocms-manifesto--dark. The reference design's /about page uses the dark
     variant — see about-manifesto-sample.html. */
  padding: 135px 0;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
  view-timeline: --feature-manifesto block;
}
.ocms-manifesto--dark {
  background: var(--feature-grey, rgb(33,35,37));
  color: rgb(212, 206, 198);
  border-top: 1px solid rgba(243,240,236,0.2);
}
.ocms-manifesto__eyebrow {
  margin: 0 36px 90px 36px;
}
/* Two-column top row: eyebrow already absolutely positioned above,
   so the row holds [empty][lead right-aligned]. On the reference design the
   eyebrow sits in the first grid cell but we render it outside
   the container — collapse it into a spacer that balances the grid. */
.ocms-manifesto__inner {
  margin: 0 36px;
  display: grid;
  grid-template-columns: repeat(24, 1fr);
  column-gap: 18px;
  row-gap: 0;
}
.ocms-manifesto__lead {
  grid-column: 17 / 25;
  font-size: 16.2px;
  font-weight: 400;
  line-height: 1.5;
  margin: 0 0 200px 0;
}
.ocms-manifesto__heading {
  grid-column: 1 / 21;
  font-size: clamp(32px, 4.5vw, 57.6px);
  font-weight: 400;
  line-height: 1.1;
  letter-spacing: -0.03em;
  margin: 0 0 36px 0;
}
.ocms-manifesto__cta-row {
  grid-column: 1 / 25;
}
/* Line-mask uses section's named timeline */
.ocms-manifesto .ocms-line-mask .ocms-line {
  animation-timeline: --feature-manifesto;
}
.ocms-manifesto .ocms-line-mask:nth-child(1) .ocms-line { animation-range: cover 17% cover 42%; }
.ocms-manifesto .ocms-line-mask:nth-child(2) .ocms-line { animation-range: cover 21% cover 46%; }
.ocms-manifesto .ocms-line-mask:nth-child(3) .ocms-line { animation-range: cover 25% cover 50%; }
.ocms-manifesto .ocms-line-mask:nth-child(4) .ocms-line { animation-range: cover 29% cover 54%; }
.ocms-manifesto__heading .ocms-line-mask {
  padding-bottom: 4px; padding-top: 2px;
}
.ocms-manifesto__cta {
  display: inline-flex;
}
@media (max-width: 600px) {
  .ocms-manifesto { margin: 80px 0; }
  .ocms-manifesto__eyebrow,
  .ocms-manifesto__inner { margin-left: 20px; margin-right: 20px; }
}

/* ============================================
   SECTION 15: Image Header (page hero with bg image)
   ============================================
   the reference design: .showroom-header (Showroom page). Like text-header
   but with a full-bleed background image. White/cream text over
   dark-tinted image. Heading positioned lower-left of section.
   ~70vh height (matches the reference design showroom-header at 1440×900).
   Bg image via --ocms-image-header-bg var
   (sanitizeCssUrl pipeline — see hero-diagonal notes). */
.ocms-image-header {
  position: relative;
  min-height: 70vh;
  /* Task #103: overflow:clip, not hidden — this section root is the direct
     ancestor of .ocms-image-header__inner, which now carries
     resolveAnimationClass's generic entrance class; hidden/scroll/auto
     here would silently redirect that class's animation-timeline:view()
     source away from the document (see entrance-animation/resolve.ts +
     Task #102's own hero.ts overflow:hidden postmortem). */
  overflow: clip;
  color: var(--feature-cream, rgb(243,240,236));
  background-image: var(--ocms-image-header-bg, none);
  background-color: var(--feature-grey, rgb(33,35,37));
  background-size: cover; background-position: center;
  display: flex;
  align-items: flex-end;
  padding-bottom: 108px;
}
.ocms-image-header::before {
  content: '';
  position: absolute; inset: 0;
  background: linear-gradient(to top, rgba(0,0,0,0.4) 0%, transparent 60%);
  pointer-events: none;
}
.ocms-image-header__inner {
  position: relative;
  z-index: 1;
  margin: 0 36px;
  width: 100%;
}
.ocms-image-header__eyebrow {
  color: color-mix(in srgb, currentColor 70%, transparent);
  margin-bottom: 27px;
}
.ocms-image-header__eyebrow::before {
  background: currentColor;
}
/* Breadcrumbs — same eyebrow typography (12.6px/600/uppercase/0.1em,
   matching .ocms-feature-eyebrow above) so a page using breadcrumbs reads
   at the same visual weight as one using the plain eyebrow, just without
   the single-item diamond marker (a "/" separator between crumbs stands
   in for it instead). margin-bottom: 27px matches the eyebrow's own
   spacing before the heading. Links start at the same muted 70%-opacity
   the eyebrow text itself uses, going to full currentColor on hover; the
   final, non-linked "current page" crumb is full opacity from the start
   so it's legible as "you are here" without needing a hover. */
.ocms-image-header__breadcrumbs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  font-size: 12.6px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  line-height: 1.3;
  margin-bottom: 27px;
}
.ocms-image-header__breadcrumbs a {
  color: color-mix(in srgb, currentColor 70%, transparent);
  text-decoration: none;
}
.ocms-image-header__breadcrumbs a:hover {
  color: currentColor;
  text-decoration: underline;
}
.ocms-image-header__breadcrumbs span[aria-current] {
  color: currentColor;
}
.ocms-image-header__breadcrumb-sep {
  margin: 0 0.6rem;
  color: color-mix(in srgb, currentColor 40%, transparent);
}
.ocms-image-header__heading {
  font-size: clamp(32px, 5vw, 57.6px);
  font-weight: 400;
  line-height: 1.0;
  letter-spacing: -0.03em;
  margin: 0;
  max-width: 680px;
  /* Explicit, not inherited — critical-css.ts's global heading rule
     (every h1/h2/etc. gets color: var(--color-text) directly) targets
     every h1 element, and a direct declaration always wins over an
     inherited value regardless of specificity. Real bug, found live
     on the first real page that used this section: without this, the heading silently rendered navy-on-photo instead of
     the intended cream-on-photo, nearly illegible. hero-feature's own
     __heading rule already carries this same explicit-color pattern for
     the identical reason — see critical-css.ts's own "must win over
     global heading color" comment. */
  color: var(--feature-cream, rgb(243, 240, 236));
}
@media (max-width: 600px) {
  .ocms-image-header { padding-bottom: 54px; }
  .ocms-image-header__inner { margin: 0 20px; }
}

/* ============================================
   SECTION 16: Awards (eyebrow + huge heading + logo marquee)
   ============================================
   the reference design: .awards. Eyebrow + full-width large heading
   (57.6px, two lines, line-mask reveal) + CONTINUOUS HORIZONTAL
   MARQUEE of logos at the bottom. The marquee is the distinctive
   element — a pure-CSS infinite scroll of the logo row.
   The marquee trick: duplicate the list twice in the HTML so
   the translate from 0 to -50% produces a seamless loop. */
.ocms-awards {
  margin: 135px 0;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
  /* Task #103: overflow:clip, not hidden — this section root is the direct
     ancestor of .ocms-awards__inner, which now carries
     resolveAnimationClass's generic entrance class; hidden/scroll/auto
     here would silently redirect that class's animation-timeline:view()
     source away from the document (see entrance-animation/resolve.ts +
     Task #102's own hero.ts overflow:hidden postmortem). clip preserves
     the marquee's own horizontal clipping (it also has its own
     .ocms-awards__marquee { overflow: hidden } for that specifically) and
     does not interfere with the named --feature-awards view-timeline used by
     the heading's line-mask reveal below (named timelines are unaffected
     by the source element's overflow value). */
  overflow: clip;
  view-timeline: --feature-awards block;
}
.ocms-awards__inner {
  margin: 0 36px;
  padding-top: 18px;
  border-top: 1px solid color-mix(in srgb, currentColor 10%, transparent);
}
.ocms-awards__eyebrow {
  margin-bottom: 108px;
}
.ocms-awards__heading {
  font-size: clamp(36px, 6vw, 96px);
  font-weight: 400;
  line-height: 1.0;
  letter-spacing: -0.03em;
  margin: 0 0 108px 0;
}
.ocms-awards .ocms-line-mask .ocms-line {
  animation-timeline: --feature-awards;
}
.ocms-awards .ocms-line-mask:nth-child(1) .ocms-line { animation-range: cover 20% cover 45%; }
.ocms-awards .ocms-line-mask:nth-child(2) .ocms-line { animation-range: cover 25% cover 50%; }
.ocms-awards__heading .ocms-line-mask {
  padding-bottom: 4px;
  padding-top: 2px;
}
/* Horizontal infinite marquee. Track is duplicated via generated
   HTML (items rendered twice) so the 50% translate loops seamlessly. */
.ocms-awards__marquee {
  position: relative;
  width: 100%;
  overflow: hidden;
  mask-image: linear-gradient(90deg, transparent 0%, black 6%, black 94%, transparent 100%);
  -webkit-mask-image: linear-gradient(90deg, transparent 0%, black 6%, black 94%, transparent 100%);
}
.ocms-awards__track {
  display: flex;
  gap: 90px;
  align-items: center;
  width: max-content;
  animation: ocms-awards-scroll 40s linear infinite;
}
@keyframes ocms-awards-scroll {
  from { transform: translateX(0); }
  to   { transform: translateX(-50%); }
}
.ocms-awards:hover .ocms-awards__track { animation-play-state: paused; }
.ocms-awards__item {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 72px;
  text-decoration: none;
  color: inherit;
  transition: opacity 0.3s ease;
}
.ocms-awards__item img {
  height: 100%;
  width: auto;
  display: block;
  max-width: none;
}
.ocms-awards__item--text {
  font-size: 32px;
  font-weight: 400;
  letter-spacing: -0.02em;
  white-space: nowrap;
}
@media (prefers-reduced-motion: reduce) {
  .ocms-awards__track { animation: none; }
}
@media (max-width: 600px) {
  .ocms-awards { margin: 80px 0; }
  .ocms-awards__inner { margin: 0 20px; }
  .ocms-awards__heading { margin-bottom: 54px; }
  .ocms-awards__eyebrow { margin-bottom: 54px; }
  .ocms-awards__track { gap: 54px; }
  .ocms-awards__item { height: 48px; }
}

/* ============================================
   SECTION 14: FAQ (accordion with +/- markers)
   ============================================
   the reference design: .faq (Approach, Contact). Uses native <details>/
   <summary> so it works without JS and is screen-reader-friendly.
   Header with eyebrow + heading, then list of expandable Q&As. */
.ocms-faq {
  margin: 135px 0;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-faq__inner {
  margin: 0 36px;
}
.ocms-faq__eyebrow {
  margin-bottom: 18px;
}
.ocms-faq__heading {
  font-size: 43.2px;
  font-weight: 400;
  line-height: 1.0;
  letter-spacing: -0.03em;
  margin: 0 0 72px 0;
  max-width: 880px;
}
.ocms-faq__item {
  border-top: 1px solid color-mix(in srgb, currentColor 10%, transparent);
}
.ocms-faq__item:last-child {
  border-bottom: 1px solid color-mix(in srgb, currentColor 10%, transparent);
}
.ocms-faq__item summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 27px 0;
  cursor: pointer;
  list-style: none;
  font-size: 21.6px;
  font-weight: 500;
  line-height: 1.3;
}
.ocms-faq__item summary::-webkit-details-marker { display: none; }
/* Plus/minus indicator — pure CSS, rotates on open */
.ocms-faq__item summary::after {
  content: '';
  flex-shrink: 0;
  width: 14px; height: 14px;
  background:
    linear-gradient(currentColor, currentColor) center / 100% 1px no-repeat,
    linear-gradient(currentColor, currentColor) center / 1px 100% no-repeat;
  transition: transform 0.25s ease;
}
.ocms-faq__item[open] summary::after {
  transform: rotate(45deg);
  background:
    linear-gradient(currentColor, currentColor) center / 100% 1px no-repeat;
  /* Only horizontal line remains visible → minus sign */
}
.ocms-faq__item summary:hover { opacity: 0.7; }
.ocms-faq__body {
  padding: 0 0 27px 0;
  max-width: 880px;
  font-size: 16.2px;
  font-weight: 400;
  line-height: 1.5;
}
.ocms-faq__body p { margin: 0 0 16px 0; }
.ocms-faq__body p:last-child { margin-bottom: 0; }
/* Topic tabs: hidden radios drive which panel shows. */
.ocms-faq__tab-input { position: absolute; opacity: 0; pointer-events: none; }
.ocms-faq__tab-list { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px 32px; margin: 0 0 36px 0; }
.ocms-faq__tab-list label {
  cursor: pointer; font-size: 16.2px; font-weight: 500; letter-spacing: 0.04em;
  text-transform: uppercase; padding: 6px 0; opacity: 0.45;
  border-bottom: 1px solid transparent; transition: opacity 0.2s;
}
.ocms-faq__tab-list label:hover { opacity: 0.8; }
.ocms-faq__tab-input:focus-visible ~ .ocms-faq__tab-list { outline: 2px solid currentColor; outline-offset: 6px; }
.ocms-faq__panel { display: none; }
.ocms-faq__cols { display: grid; grid-template-columns: 1fr 1fr; gap: 0 54px; align-items: start; }
@media (max-width: 900px) { .ocms-faq__cols { grid-template-columns: 1fr; } }
.ocms-faq__tab-input:nth-of-type(1):checked ~ .ocms-faq__tab-list label:nth-of-type(1),
.ocms-faq__tab-input:nth-of-type(2):checked ~ .ocms-faq__tab-list label:nth-of-type(2),
.ocms-faq__tab-input:nth-of-type(3):checked ~ .ocms-faq__tab-list label:nth-of-type(3),
.ocms-faq__tab-input:nth-of-type(4):checked ~ .ocms-faq__tab-list label:nth-of-type(4),
.ocms-faq__tab-input:nth-of-type(5):checked ~ .ocms-faq__tab-list label:nth-of-type(5),
.ocms-faq__tab-input:nth-of-type(6):checked ~ .ocms-faq__tab-list label:nth-of-type(6) { opacity: 1; border-bottom-color: currentColor; }
.ocms-faq__tab-input:nth-of-type(1):checked ~ .ocms-faq__panel:nth-of-type(1),
.ocms-faq__tab-input:nth-of-type(2):checked ~ .ocms-faq__panel:nth-of-type(2),
.ocms-faq__tab-input:nth-of-type(3):checked ~ .ocms-faq__panel:nth-of-type(3),
.ocms-faq__tab-input:nth-of-type(4):checked ~ .ocms-faq__panel:nth-of-type(4),
.ocms-faq__tab-input:nth-of-type(5):checked ~ .ocms-faq__panel:nth-of-type(5),
.ocms-faq__tab-input:nth-of-type(6):checked ~ .ocms-faq__panel:nth-of-type(6) { display: block; }
@media (max-width: 600px) {
  .ocms-faq { margin: 80px 0; }
  .ocms-faq__inner { margin: 0 20px; }
  .ocms-faq__heading { font-size: 28px; margin-bottom: 36px; }
  .ocms-faq__item summary { font-size: 16.2px; padding: 18px 0; }
}

/* No-JS ask-a-question widget (Task #113) — shared markup/structure via
   shared/faq-ask-widget/render.ts, styled here in this section's own
   the reference design idiom (--feature-blue/--feature-cream/--feature-grey, the same
   literal brand values used sitewide — see custom-sections.ts's own header
   comment on why these are never actually DEFINED as real CSS custom
   properties anywhere in this codebase, fallback-only). Deliberately
   .ocms-faq-ask__* (hyphenated), distinct from this section's own
   .ocms-faq__* (double-underscore) accordion-item classes above — see
   the shared render file's own header comment for why. */
.ocms-faq-ask {
  /* No max-width cap. The FAQ QUESTION rows above (.ocms-faq__item /
     summary) are themselves uncapped — only the answer TEXT
     (.ocms-faq__body) and the section heading are capped at 880px for
     readability. This box's own title reads as a "question" row (it
     shares summary's exact font-size/weight/color), so it must match the
     uncapped item-row width, not the narrower answer-text width, to
     genuinely look like the last entry in the list rather than a
     visibly narrower box beneath it. Previously max-width: 880px. */
  /* No margin-top, no border-top of its own — .ocms-faq__item:last-child
     (above) already supplies a border-bottom divider right after "Where
     are your chairs made?"; this box used to ALSO draw its own separate
     border-top 72px+36px further down, producing two visible dividers
     with a large dead gap between them. padding-top: 27px matches
     summary's own top padding exactly, so this reads as the next row in
     the same list, not a separate section floating below it. Previously
     margin: 72px 0 0; padding-top: 36px; border-top: 1px solid .... */
  padding-top: 27px;
}
.ocms-faq-ask__title {
  font-size: 21.6px; font-weight: 500; margin: 0 0 18px;
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-faq-ask__form { display: flex; gap: 12px; flex-wrap: wrap; }
.ocms-faq-ask__input {
  /* No max-width cap — the input fills the remaining row width after the
     button, so input+button together span the full .ocms-faq-ask width
     (880px, matching .ocms-faq__body/.ocms-faq__heading above), reading
     as a full-width row like the FAQ items above it, not a narrow search
     box. Previously capped at max-width: 420px. */
  flex: 1 1 320px; padding: 14px 18px;
  border: 1px solid color-mix(in srgb, currentColor 15%, transparent);
  border-radius: 4px; font-size: 16.2px;
  color: var(--feature-grey, rgb(33,35,37));
  background: var(--feature-cream, rgb(243,240,236));
}
.ocms-faq-ask__button {
  padding: 14px 27px; border: none; border-radius: 4px;
  background: var(--feature-blue, ${brand}); color: rgb(243,240,236);
  font-size: 16.2px; font-weight: 500; cursor: pointer;
}
.ocms-faq-ask__button:hover { opacity: 0.85; }
/* Fixed height — same disclosed, accepted tradeoff as faq.ts's own
   identical widget CSS: a real iframe scrolls its own content by default
   with zero extra markup, so this is cosmetic (no visual scroll-affordance
   cue), never a content-loss issue. See faq.ts's own comment for the full
   rationale (a real fix needs CSS inside the reply document itself, not
   here). */
.ocms-faq-ask__frame {
  /* Was max-width: 880px, matching .ocms-faq-ask's own former cap — now
     that the parent is uncapped (see .ocms-faq-ask's own comment above),
     leaving this capped would visibly narrow the reply box below a now-
     wider input row, an inconsistent, broken-looking mismatch. */
  display: block; width: 100%; height: 220px;
  margin: 27px 0 0; border: 1px solid color-mix(in srgb, currentColor 10%, transparent);
  border-radius: 8px;
}
@media (max-width: 600px) {
  /* No mobile override needed — the base padding-top: 27px (no margin)
     already matches the tighter mobile item rhythm (summary's own mobile
     padding drops to 18px 0, so 27px still reads as a normal next-row gap,
     not stretched). Previously margin-top: 54px; padding-top: 27px;,
     which reintroduced the same large dead gap this fix removes above. */
}

/* ============================================
   SECTION 13: Contact Details (labeled info rows)
   ============================================
   the reference design: .contact-details. Multiple rows, each with a label
   on the left (col 1-12) and info blocks on the right (col 13-24).
   Top-border separator between rows. */
.ocms-contact-details {
  margin: 135px 0;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-contact-details__inner {
  margin: 0 36px;
}
.ocms-contact-details__row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 18px;
  border-top: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  padding-top: 18px;
  margin-bottom: 90px;
}
.ocms-contact-details__row:last-child { margin-bottom: 0; }
.ocms-contact-details__label {
  margin: 0;
}
.ocms-contact-details__blocks {
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 18px;
}
.ocms-contact-details__block {
  font-size: 16.2px;
  font-weight: 400;
  line-height: 1.5;
}
.ocms-contact-details__block p { margin: 0; }
.ocms-contact-details__block a {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
  text-decoration-color: color-mix(in srgb, currentColor 40%, transparent);
}
.ocms-contact-details__block a:hover {
  text-decoration-color: currentColor;
}
@media (max-width: 900px) {
  .ocms-contact-details__row {
    display: block;
  }
  .ocms-contact-details__label { margin-bottom: 18px; }
  .ocms-contact-details__blocks { grid-template-columns: 1fr; row-gap: 18px; }
}
@media (max-width: 600px) {
  .ocms-contact-details { margin: 80px 0; }
  .ocms-contact-details__inner { margin: 0 20px; }
  .ocms-contact-details__row { margin-bottom: 54px; }
}

/* ============================================
   SECTION 12: Founders (portrait cards + intro)
   ============================================
   the reference design: .founders (About page). Section label top.
   Narrow intro paragraph bottom-left (cols 1-6), 2 portrait
   cards on the right (cols 11-24). Each card: tall portrait
   image + name + role. Great for founders, leadership. */
.ocms-founders {
  margin: 135px 0;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-founders__inner {
  margin: 0 36px;
  display: grid;
  grid-template-columns: repeat(24, 1fr);
  column-gap: 18px;
}
.ocms-founders__eyebrow {
  grid-column: 1 / 25;
  margin-bottom: 18px;
}
.ocms-founders__intro {
  grid-column: 1 / 7;
  grid-row: 2;
  font-size: 16.2px;
  font-weight: 400;
  line-height: 1.5;
  align-self: end;
  margin-bottom: 63px;
}
.ocms-founders__blocks {
  grid-column: 11 / 25;
  grid-row: 2;
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 18px;
}
.ocms-founders__block {
  display: flex;
  flex-direction: column;
}
.ocms-founders__image {
  width: 100%;
  aspect-ratio: 1568 / 2080;
  overflow: hidden;
}
.ocms-founders__image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ocms-founders__name {
  font-size: 21.6px;
  font-weight: 400;
  line-height: 1.2;
  margin: 18px 0 5.4px 0;
}
.ocms-founders__role {
  font-size: 10.8px;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: color-mix(in srgb, currentColor 60%, transparent);
  margin: 0;
}
@media (max-width: 900px) {
  .ocms-founders__inner { display: block; }
  .ocms-founders__intro { margin-bottom: 36px; }
  .ocms-founders__blocks {
    display: grid; grid-template-columns: 1fr 1fr; gap: 18px;
  }
}
@media (max-width: 600px) {
  .ocms-founders { margin: 80px 0; }
  .ocms-founders__inner { margin: 0 20px; }
  .ocms-founders__blocks { grid-template-columns: 1fr; }
}

/* ============================================
   SECTION 11: Text Blocks (eyebrow + heading + 2-col content list)
   ============================================
   the reference design: .text-blocks (About, Approach). Eyebrow on left
   col 1-10, heading + stacked blocks on right col 11-24.
   Each block: short title (left, 283px) + richtext (right, 435px).
   Great for values/principles lists. */
.ocms-text-blocks {
  margin: 0 0 135px 0;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-text-blocks__inner {
  margin: 0 36px;
  display: grid;
  grid-template-columns: repeat(24, 1fr);
  column-gap: 18px;
}
.ocms-text-blocks__eyebrow {
  grid-column: 1 / 11;
}
.ocms-text-blocks__heading {
  grid-column: 11 / 25;
  font-size: 43.2px;
  font-weight: 400;
  line-height: 1.0;
  letter-spacing: -0.03em;
  margin: 9px 0 117px 0;
}
.ocms-text-blocks__list {
  grid-column: 11 / 25;
  display: flex;
  flex-direction: column;
}
.ocms-text-blocks__block {
  display: grid;
  grid-template-columns: 283px 1fr;
  column-gap: 18px;
  padding: 27px 0;
  border-top: 1px solid color-mix(in srgb, currentColor 10%, transparent);
}
.ocms-text-blocks__block:first-child { border-top: none; padding-top: 0; }
.ocms-text-blocks__title {
  font-size: 21.6px;
  font-weight: 600;
  line-height: 1.2;
  margin: 0;
}
.ocms-text-blocks__body {
  font-size: 14.4px;
  font-weight: 400;
  line-height: 1.5;
}
.ocms-text-blocks__body p { margin: 0 0 12px 0; }
.ocms-text-blocks__body p:last-child { margin-bottom: 0; }
@media (max-width: 900px) {
  .ocms-text-blocks__inner { display: block; }
  .ocms-text-blocks__eyebrow { margin-bottom: 18px; }
  .ocms-text-blocks__heading { margin-bottom: 54px; font-size: 32px; }
  .ocms-text-blocks__block {
    display: block;
  }
  .ocms-text-blocks__title { margin-bottom: 9px; }
}
@media (max-width: 600px) {
  .ocms-text-blocks { margin-bottom: 80px; }
  .ocms-text-blocks__inner { margin: 0 20px; }
}

/* ============================================
   SECTION 10: Asset (centered standalone image)
   ============================================
   the reference design: .asset (Project detail pages). Centered
   portrait/landscape image, ~790px max-width. Separator moment
   between prose sections. Aspect ratio respects the source image. */
.ocms-asset {
  margin: 36px 0;
  padding: 0 36px;
  display: flex;
  justify-content: center;
}
.ocms-asset__image {
  max-width: 790px;
  width: 100%;
}
.ocms-asset__image img {
  width: 100%;
  height: auto;
  display: block;
}
@media (max-width: 600px) {
  .ocms-asset { padding: 0 20px; margin: 27px 0; }
}

/* ============================================
   SECTION 9: Text + Asset (image beside narrow text)
   ============================================
   the reference design: .text-asset (About, Contact, Showroom).
   Image on one side (full-height portrait, ~2:3), narrow
   vertically-centered text block on the other. 24-col grid.
   Two variants: image-right (default) and image-left. */
.ocms-text-asset {
  padding: 135px 0;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-text-asset--dark {
  background: var(--feature-grey, rgb(33,35,37));
  color: rgb(212, 206, 198);
}
.ocms-text-asset__inner {
  margin: 0 36px;
  display: grid;
  grid-template-columns: repeat(24, 1fr);
  column-gap: 18px;
  align-items: center;
}
/* Default: text left, image right */
.ocms-text-asset__text {
  grid-column: 2 / 11;
  padding-left: 116px;
}
.ocms-text-asset__eyebrow {
  margin-bottom: 27px;
  color: color-mix(in srgb, currentColor 60%, transparent);
}
.ocms-text-asset__body {
  font-size: 14.4px;
  font-weight: 400;
  line-height: 1.5;
}
.ocms-text-asset__body p { margin: 0 0 16px 0; }
.ocms-text-asset__body p:last-child { margin-bottom: 0; }
.ocms-text-asset__image {
  grid-column: 13 / 25;
  overflow: hidden;
}
.ocms-text-asset__image img {
  width: 100%;
  aspect-ratio: 675 / 1013;
  object-fit: cover;
  display: block;
}
/* Variant: image left, text right */
.ocms-text-asset--image-left .ocms-text-asset__text {
  grid-column: 14 / 23;
  padding-left: 0;
  padding-right: 116px;
}
.ocms-text-asset--image-left .ocms-text-asset__image {
  grid-column: 1 / 13;
}
@media (max-width: 900px) {
  .ocms-text-asset__inner {
    display: block;
  }
  .ocms-text-asset__text,
  .ocms-text-asset--image-left .ocms-text-asset__text {
    padding: 27px 0 0 0;
  }
  .ocms-text-asset__image img {
    aspect-ratio: 3 / 2;
  }
}
@media (max-width: 600px) {
  .ocms-text-asset { margin: 80px 0; }
  .ocms-text-asset__inner { margin: 0 20px; }
}

/* ============================================
   SECTION 8: Text Block (2-column editorial prose)
   ============================================
   the reference design: section.text (Project, Privacy, Terms pages).
   Numbered label top-left, mid-size heading below it,
   rich content right column. 24-col grid, top border.
   Used for long-form docs and project overviews. */
.ocms-text-block {
  margin: 135px 0;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-text-block__inner {
  margin: 0 36px;
  padding-top: 18px;
  border-top: 1px solid color-mix(in srgb, currentColor 10%, transparent);
  display: grid;
  grid-template-columns: repeat(24, 1fr);
  column-gap: 18px;
}
/* Left side: numbered label then heading (stacked, cols 1-9 on grid) */
.ocms-text-block__label {
  grid-column: 1 / 10;
  margin: 0;
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-text-block__heading {
  grid-column: 1 / 9;
  font-size: 43.2px;
  font-weight: 400;
  line-height: 1.0;
  letter-spacing: -0.03em;
  margin: 36px 0 0 0;
  color: var(--feature-grey, rgb(33,35,37));
}
/* Right side: rich content (cols 11-19) */
.ocms-text-block__column {
  grid-column: 11 / 20;
  grid-row: 1 / 3;
}
.ocms-text-block__richtext {
  font-size: 16.2px;
  font-weight: 400;
  line-height: 1.6;
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-text-block__richtext p { margin: 0 0 18px 0; }
.ocms-text-block__richtext p:last-child { margin-bottom: 0; }
.ocms-text-block__richtext ul,
.ocms-text-block__richtext ol {
  margin: 0 0 18px 0;
  padding-left: 20px;
}
/* Hollow-circle bullet matches the reference design's editorial list style. */
.ocms-text-block__richtext ul { list-style-type: circle; }
.ocms-text-block__richtext li { margin-bottom: 9px; line-height: 1.6; }
.ocms-text-block__richtext li::marker { color: color-mix(in srgb, currentColor 60%, transparent); }
.ocms-text-block__richtext li:last-child { margin-bottom: 0; }
.ocms-text-block__richtext strong { font-weight: 600; }
.ocms-text-block__richtext a {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
  text-decoration-thickness: 1px;
  text-decoration-color: color-mix(in srgb, currentColor 40%, transparent);
}
.ocms-text-block__richtext a:hover {
  text-decoration-color: currentColor;
}
.ocms-text-block__richtext h3 {
  font-size: 21.6px; font-weight: 500; line-height: 1.2;
  margin: 27px 0 9px 0;
}
@media (max-width: 900px) {
  .ocms-text-block__inner {
    display: block;
  }
  .ocms-text-block__heading {
    margin-bottom: 36px;
  }
}
@media (max-width: 600px) {
  .ocms-text-block { margin: 80px 0; }
  .ocms-text-block__inner { margin: 0 20px; }
  .ocms-text-block__heading { font-size: 28px; }
  .ocms-text-block__richtext { font-size: 14.4px; }
}

/* ============================================
   SECTION 7: Text Header (page-level heading)
   ============================================
   the reference design: .text-header (Collection, Contact, Privacy, Terms).
   Simple wrapper: eyebrow + large heading with line-mask reveal.
   Two layouts — centered (is-layout-1) and left (is-layout-2).
   Measurements match the reference design exactly: 198px top padding,
   27px gap between eyebrow and heading, 54px margin-bottom. */
.ocms-text-header {
  margin-bottom: 54px;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-text-header__inner {
  margin: 0 36px;
  padding-top: 198px;
}
.ocms-text-header__heading {
  margin-top: 27px;
  max-width: 880px;
}
.ocms-text-header--centered .ocms-text-header__inner {
  text-align: center;
}
.ocms-text-header--centered .ocms-text-header__eyebrow {
  justify-content: center;
}
.ocms-text-header--centered .ocms-text-header__heading {
  margin-left: auto; margin-right: auto;
}
/* Line-mask reveal timing lives in text-header/reveal.ts. */
${generateLineRevealCSS(TEXT_HEADER_REVEAL)}
.ocms-text-header__heading .ocms-line-mask {
  padding-bottom: 4px;
  padding-top: 2px;
}
@media (max-width: 600px) {
  .ocms-text-header { margin-bottom: 36px; }
  .ocms-text-header__inner { margin: 0 20px; padding-top: 120px; }
}

/* ============================================
   SECTION 19: Team (carousel with portrait/landscape cards)
   ============================================
   the reference design: .team. Horizontal card gallery with eyebrow,
   oversized one-line heading, arrow-nav, and scroll-snap carousel.
   The reference design uses GSAP translate3d carousel; we use CSS scroll-snap. */
.ocms-team {
  margin: 135px 0;
  background: transparent;
}
.ocms-team__container {
  margin: 0 36px;
  padding-top: 18px;
}
.ocms-team__head {
  position: relative;
}
.ocms-team__eyebrow {
  font-size: 12.6px;
  font-weight: 600;
  letter-spacing: 1.26px;
  line-height: 16.38px;
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-team__heading {
  font-size: 115.2px;
  font-weight: 400;
  letter-spacing: -3.456px;
  line-height: 109.44px;
  margin: 117px 0 45px;
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-team__arrow-nav {
  position: absolute;
  top: 198px;
  right: 0;
  display: flex;
  gap: 9px;
}
.ocms-team__button {
  width: 45px;
  height: 45px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  cursor: default;
  color: var(--feature-grey, rgb(33,35,37));
  padding: 0;
}
.ocms-team__button--prev svg {
  transform: rotate(180deg);
}
.ocms-team__wrapper {
  height: 638px;
  overflow: visible;
}
.ocms-team__blocks {
  display: flex;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
  -ms-overflow-style: none;
}
.ocms-team__blocks::-webkit-scrollbar { display: none; }
.ocms-team__block {
  flex-shrink: 0;
  height: 638px;
  margin-right: 18px;
  scroll-snap-align: start;
  display: flex;
  flex-direction: column;
}
.ocms-team__block--portrait { width: 444px; }
.ocms-team__block--landscape { width: 560px; }
.ocms-team__image {
  overflow: clip;
  object-fit: cover;
  display: block;
  width: 100%;
}
.ocms-team__block--portrait .ocms-team__image { height: 588px; }
.ocms-team__block--landscape .ocms-team__image { height: 436px; }
.ocms-team__name {
  font-size: 18px;
  font-weight: 400;
  line-height: 23.4px;
  margin: 9px 0 3.6px;
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-team__role {
  font-size: 10.8px;
  font-weight: 500;
  letter-spacing: 0.864px;
  line-height: 14.04px;
  color: rgba(33,35,37,0.6);
  text-transform: uppercase;
}
@media (max-width: 600px) {
  .ocms-team { margin: 72px 0; }
  .ocms-team__container { margin: 0 20px; }
  .ocms-team__heading { font-size: 64px; line-height: 61px; letter-spacing: -2px; margin: 54px 0 27px; }
  .ocms-team__arrow-nav { top: 130px; }
  .ocms-team__block--portrait { width: 280px; }
  .ocms-team__block--landscape { width: 320px; }
  .ocms-team__wrapper { height: 420px; }
  .ocms-team__block { height: 420px; }
  .ocms-team__block--portrait .ocms-team__image { height: 380px; }
  .ocms-team__block--landscape .ocms-team__image { height: 290px; }
}

/* ============================================
   SECTION 20: About Header (dark hero with video + SVG)
   ============================================
   the reference design: .about-header (/about). Dark section (rgb(33,35,37)),
   cream text (rgb(212,206,198)). Padding-top: 198px. Eyebrow +
   57.6px centered 2-line heading with line-mask reveal + full-width
   video asset + absolute SVG decoration that extends 493px below
   the section via overflow: visible. */
.ocms-about-header {
  background: rgb(33,35,37);
  color: rgb(212,206,198);
  padding-top: 198px;
  position: relative;
  overflow: visible;
}
.ocms-about-header__container {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin: 0 36px;
}
.ocms-about-header__eyebrow {
  font-size: 12.6px;
  font-weight: 600;
  letter-spacing: 1.26px;
  color: rgb(212,206,198);
  text-align: center;
  text-transform: uppercase;
  margin: 0;
}
.ocms-about-header__eyebrow::before { display: none; }
.ocms-about-header__heading {
  font-size: 57.6px;
  font-weight: 400;
  letter-spacing: -1.728px;
  line-height: 57.6px;
  margin: 27px 0 54px;
  text-align: center;
  width: 675px;
  color: rgb(212,206,198);
}
.ocms-about-header__asset {
  position: relative;
  width: 1368px;
  height: 570px;
  flex-shrink: 0;
}
.ocms-about-header__video,
.ocms-about-header__image {
  display: block;
  width: 1368px;
  height: 570px;
  object-fit: cover;
}
/* SVG decoration — absolute, overflows section bottom intentionally */
.ocms-about-header__svg {
  position: absolute;
  top: 0;
  left: 160px;
  width: 1115px;
  height: 1455px;
  overflow: visible;
  pointer-events: none;
}
.ocms-about-header__path1,
.ocms-about-header__path2 {
  fill: none;
  stroke: rgb(212,206,198);
  stroke-width: 1.2;
  opacity: 0.2;
}
/* SVG path draw-in keyframes (path lengths are fixed decorative geometry) */
@keyframes ocms-ah-path1-draw {
  from { stroke-dasharray: 0 1913.76px; }
  to   { stroke-dasharray: 1913.76px 1913.76px; }
}
@keyframes ocms-ah-path2-draw {
  from { stroke-dasharray: 0 1480.97px; }
  to   { stroke-dasharray: 1480.97px 1480.97px; }
}
@media (max-width: 600px) {
  .ocms-about-header { padding-top: 120px; }
  .ocms-about-header__container { margin: 0 20px; }
  .ocms-about-header__heading { font-size: 36px; line-height: 38px; letter-spacing: -0.9px; width: auto; margin: 18px 0 36px; }
  .ocms-about-header__asset { width: 100%; height: auto; aspect-ratio: 2.4/1; }
  .ocms-about-header__video,
  .ocms-about-header__image { width: 100%; height: 100%; }
  .ocms-about-header__svg { display: none; }
}

/* ============================================
   SECTION 21: About Beliefs (staggered word reveal)
   ============================================
   the reference design: .about-beliefs (/about). Light section ~851px.
   Eyebrow with top border, then three belief blocks in a flex-column
   with horizontal stagger margins. Each block has a 172.8px word in
   a clipped overflow mask (scroll-driven translateY reveal) + a cream
   pill subtitle positioned via static translate(18px,-27px) offset.
   Single-path SVG background draws in as section scrolls. */
.ocms-about-beliefs {
  position: relative;
  margin: 36px 0;
  background: transparent;
  color: var(--feature-grey, rgb(33,35,37));
  overflow: visible;
}
.ocms-about-beliefs__eyebrow {
  display: flex;
  align-items: center;
  margin: 0 36px;
  padding: 18px 0 0;
  font-size: 12.6px;
  font-weight: 600;
  line-height: 16.38px;
  letter-spacing: 1.26px;
  text-transform: uppercase;
  color: var(--feature-grey, rgb(33,35,37));
  border-top: 1px solid rgba(33,35,37,0.2);
}
.ocms-about-beliefs__eyebrow::before { display: none; }
.ocms-about-beliefs__container {
  display: flex;
  flex-direction: column;
  margin: 0 36px;
  padding: 162px 0;
  overflow: hidden;
}
.ocms-about-beliefs__block {
  display: flex;
  align-items: flex-start;
  margin: 4.5px 0;
}
.ocms-about-beliefs__block:nth-child(1) { margin-left: 486px; }
.ocms-about-beliefs__block:nth-child(2) { margin-left: 279px; }
.ocms-about-beliefs__block:nth-child(3) { margin-left: 486px; }
.ocms-about-beliefs__heading {
  display: block;
  font-size: 172.8px;
  font-weight: 400;
  line-height: 172.8px;
  letter-spacing: -5.58px;
  margin: -18px 0;
  padding: 9px;
  overflow: hidden;
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-about-beliefs__mask {
  display: block;
  font-size: 172.8px;
  font-weight: 400;
  line-height: 172.8px;
  letter-spacing: -5.58px;
  transform: translateY(150%);
  animation: ocms-line-reveal ease-out both;
}
.ocms-about-beliefs__title {
  display: block;
  font-size: 10.8px;
  font-weight: 500;
  line-height: 13.5px;
  letter-spacing: 0.864px;
  text-transform: uppercase;
  padding: 4.5px 9px;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
  transform: translate(18px, -27px);
  white-space: nowrap;
}
/* SVG background — absolute, fills section */
.ocms-about-beliefs__background {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.ocms-about-beliefs__svg {
  position: absolute;
  width: 1440px;
  height: 900px;
}
.ocms-about-beliefs__svg path {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.2;
  color: rgba(33,35,37,0.2);
  stroke-dasharray: 0 999999px;
}
@keyframes ocms-ab-path-draw {
  from { stroke-dasharray: 0 999999px; }
  to   { stroke-dasharray: 999999px 999999px; }
}
@media (max-width: 600px) {
  .ocms-about-beliefs__container { margin: 0 20px; padding: 90px 0; }
  .ocms-about-beliefs__eyebrow { margin: 0 20px; }
  .ocms-about-beliefs__block:nth-child(1),
  .ocms-about-beliefs__block:nth-child(2),
  .ocms-about-beliefs__block:nth-child(3) { margin-left: 0; }
  .ocms-about-beliefs__heading { font-size: 90px; line-height: 90px; letter-spacing: -2.8px; }
  .ocms-about-beliefs__mask { font-size: 90px; line-height: 90px; letter-spacing: -2.8px; }
}

/* ============================================
   SECTION 22: Approach Header (sticky clip-path reveal)
   ============================================
   the reference design: .approach-header (/approach). 2229px tall. Centered
   eyebrow + 57.6px heading + a 1800px wrapper containing a STICKY
   828px image container. Two absolutely-positioned images overlap:
   base photo + overlay PNG revealed from bottom via clip-path inset
   scroll animation as the user scrolls through the tall wrapper. */
.ocms-approach-header {
  position: relative;
  padding-bottom: 36px;
  background: var(--feature-cream, rgb(243,240,236));
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-approach-header__container {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin: 0 36px;
  padding-top: 198px;
  text-align: center;
}
.ocms-approach-header__eyebrow {
  font-size: 12.6px;
  font-weight: 600;
  line-height: 16.38px;
  letter-spacing: 1.26px;
  text-transform: uppercase;
  text-align: center;
  color: var(--feature-grey, rgb(33,35,37));
  margin: 0;
}
.ocms-approach-header__eyebrow::before { display: none; }
.ocms-approach-header__heading {
  font-size: 57.6px;
  font-weight: 400;
  line-height: 57.6px;
  letter-spacing: -1.728px;
  margin: 27px 0 54px;
  text-align: center;
  width: 479px;
  color: var(--feature-grey, rgb(33,35,37));
}
.ocms-approach-header__heading .ocms-line-mask {
  display: block;
  position: relative;
  overflow: clip;
  margin: -18px 0;
  padding: 9px 0;
  text-align: center;
}
.ocms-approach-header__wrapper {
  position: relative;
  width: 1368px;
  height: 1800px;
}
.ocms-approach-header__assets {
  position: sticky;
  top: 0;
  height: 828px;
  display: flex;
  width: 1368px;
}
.ocms-approach-header__mask {
  position: absolute;
  width: 1368px;
  height: 828px;
  overflow: hidden;
}
.ocms-approach-header__base,
.ocms-approach-header__overlay {
  display: block;
  position: absolute;
  inset: 0;
  width: 1368px;
  height: 828px;
  object-fit: cover;
  overflow: clip;
}
.ocms-approach-header__overlay {
  background: var(--feature-cream, rgb(243,240,236));
  /* No default clip-path — overlay visible without animation.
     animation-fill-mode:both applies the from keyframe (hidden)
     once the animation is attached, so it hides before scroll range. */
}
@keyframes ocms-apph-reveal {
  from { clip-path: inset(0 0 100%); }
  to   { clip-path: inset(0 0 0%); }
}
@media (max-width: 600px) {
  .ocms-approach-header__container { margin: 0 20px; padding-top: 120px; }
  .ocms-approach-header__heading { width: auto; font-size: 36px; line-height: 38px; letter-spacing: -0.9px; }
  .ocms-approach-header__wrapper { width: 100%; height: 1200px; }
  .ocms-approach-header__assets { width: 100%; height: 400px; }
  .ocms-approach-header__mask { width: 100%; height: 400px; }
  .ocms-approach-header__base,
  .ocms-approach-header__overlay { width: 100%; height: 400px; }
}

/* ============================================
   SECTION 23: Process (dark, vertical sticky panels)
   ============================================
   the reference design: .process (/approach). 6300px tall with
   GSAP horizontal scroll (10251px wide). Our adaptation:
   500vh vertical section, sticky container pins for 500vh,
   5 panels (intro + 4 phases) crossfade via scroll-driven
   opacity. Progress bar fills via scaleX(0→1). */
.ocms-process {
  position: relative;
  height: 500vh;
  background: rgb(33,35,37);
  color: rgb(243,240,236);
}
.ocms-process__sticky {
  position: sticky;
  top: 0;
  height: 100vh;
  overflow: hidden;
}
.ocms-process__eyebrow {
  position: absolute;
  top: 54px;
  left: 36px;
  font-size: 12.6px;
  font-weight: 600;
  line-height: 16.38px;
  letter-spacing: 1.26px;
  text-transform: uppercase;
  color: rgb(243,240,236);
  margin: 0;
}
.ocms-process__eyebrow::before { display: none; }
.ocms-process__progress {
  position: absolute;
  top: 36px;
  left: 36px;
  width: calc(100% - 72px);
  height: 1px;
  background: rgba(243,240,236,0.2);
}
.ocms-process__progress-bar {
  position: absolute;
  inset: 0;
  background: rgb(243,240,236);
  transform: scaleX(0);
  transform-origin: left;
}
.ocms-process__panel {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.ocms-process__panel--intro {
  flex-direction: column;
  justify-content: flex-end;
  padding-bottom: 216px;
  padding-left: 115.2px;
  align-items: flex-start;
}
.ocms-process__intro-heading {
  font-size: 57.6px;
  font-weight: 400;
  line-height: 57.6px;
  letter-spacing: -1.728px;
  margin: 0 0 36px;
  color: rgb(243,240,236);
  max-width: 600px;
}
.ocms-process__intro-text {
  font-size: 16.2px;
  font-weight: 400;
  line-height: 21.06px;
  color: rgba(243,240,236,0.8);
  width: 270px;
}
.ocms-process__panel--1,
.ocms-process__panel--2,
.ocms-process__panel--3,
.ocms-process__panel--4 { opacity: 0; }
.ocms-process__phase {
  display: flex;
  align-items: center;
  gap: 54px;
  width: 100%;
  max-width: 1368px;
  padding: 0 36px;
}
.ocms-process__phase-text { flex: 0 0 387px; }
.ocms-process__phase-image { flex: 1; overflow: hidden; }
.ocms-process__phase-image img {
  display: block;
  width: 100%;
  height: 540px;
  object-fit: cover;
}
.ocms-process__phase-number {
  font-size: 12.6px;
  font-weight: 600;
  line-height: 16.38px;
  letter-spacing: 1.26px;
  text-transform: uppercase;
  color: rgba(243,240,236,0.6);
  margin: 0;
}
.ocms-process__phase-title {
  font-size: 43.2px;
  font-weight: 400;
  line-height: 43.2px;
  letter-spacing: -1.296px;
  margin: 18px 0;
  color: rgb(212,206,198);
}
.ocms-process__phase-desc {
  font-size: 14.4px;
  font-weight: 400;
  line-height: 18.72px;
  color: rgba(243,240,236,0.8);
  width: 270px;
}
.ocms-process__cta { margin-top: 28px; }
.ocms-process .ocms-process__cta a.ocms-feature-btn {
  background: #fff; color: rgb(33,35,37); border: 1px solid #fff;
  backdrop-filter: none; -webkit-backdrop-filter: none;
  font-size: clamp(13px, 1.1vw, 22px); padding: 1.5em 2.5em;
}
.ocms-process .ocms-process__cta a.ocms-feature-btn:hover {
  background: rgba(255,255,255,0.15); color: #fff;
}
@keyframes ocms-proc-cta-live { from { pointer-events: auto; visibility: visible; } to { pointer-events: auto; visibility: visible; } }
@keyframes ocms-proc-fade-in  { from { opacity: 0; } to { opacity: 1; } }
@keyframes ocms-proc-fade-out { from { opacity: 1; } to { opacity: 0; } }
@keyframes ocms-proc-bar      { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@media (max-width: 600px) {
  .ocms-process { height: auto; }
  .ocms-process__sticky { position: relative; height: auto; overflow: visible; }
  .ocms-process__eyebrow { top: 24px; left: 20px; }
  .ocms-process__progress { display: none; }
  .ocms-process__panel {
    position: relative;
    inset: unset;
    flex-direction: column;
    justify-content: flex-start;
    align-items: flex-start;
    padding: 80px 20px 60px;
  }
  .ocms-process__panel--intro { padding-left: 20px; padding-bottom: 60px; }
  .ocms-process__panel--1,
  .ocms-process__panel--2,
  .ocms-process__panel--3,
  .ocms-process__panel--4 { opacity: 1; }
  .ocms-process__intro-heading { font-size: 36px; line-height: 40px; max-width: 100%; }
  .ocms-process__phase { flex-direction: column; gap: 24px; padding: 0; }
  .ocms-process__phase-text { flex: none; width: 100%; }
  .ocms-process__phase-image { width: 100%; }
  .ocms-process__phase-image img { height: 280px; }
  .ocms-process__phase-title { font-size: 30px; line-height: 34px; }
}

`);

// ===========================================
// HELPER: Wrap text in line-mask spans
// ===========================================
// the reference design splits each visual line into
// .line-mask > .line for the reveal animation.
// We approximate by splitting on sentences or
// by a max character width.
//
// maxCharsPerLine's estimate branch is a genuine approximation, not a
// real layout measurement — it guesses where the browser will wrap at
// render time, with no knowledge of the actual viewport width or
// rendered font metrics. Real callers here almost never hit it: every
// heading call site passes text the CMS content itself already
// carries explicit '\n' breaks in (matching the reference design's own
// deliberate-typographic-break authoring convention), which the
// EXPLICIT branch above handles correctly and exactly, at any width.
// client-story's quote (2026-09-20, disclosed live bug — "looks like
// we have manual line breaks when th[e] line should wrap based upon
// the vw") is the one caller that reliably hits the estimate branch:
// testimonial quotes are ordinary prose with no manual breaks, so at
// any viewport where the real rendered wrap points differ from the
// character-count guess, the "line-by-line" reveal visibly disagreed
// with where the text actually wrapped. Fixed at that one call site
// by passing Number.POSITIVE_INFINITY as maxCharsPerLine — the SAME
// algorithm below then never finds a line "full enough" to break, so
// the whole quote becomes a single .line-mask/.line pair and the
// browser's own real, responsive text wrapping applies normally
// inside it (still one reveal animation, just no longer trying to
// fake per-line staggering with numbers CSS never validated). Kept as
// a call-site argument rather than a change to this shared function's
// own logic or default — every other caller's headings still get the
// per-line reveal they were built for, unaffected.
export function wrapInLineMasks(text: string, maxCharsPerLine: number = 45): string {
  // Explicit '\n' = forced line break. Each segment becomes its own mask.
  if (text.includes('\n')) {
    return text.split('\n')
      .filter(s => s.trim().length > 0)
      .map(seg => `<span class="ocms-line-mask"><span class="ocms-line">${escapeHtml(seg.trim())}</span></span>`)
      .join('\n          ');
  }

  const words = text.split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    if (currentLine.length + word.length + 1 > maxCharsPerLine && currentLine.length > 0) {
      lines.push(currentLine.trim());
      currentLine = word;
    } else {
      currentLine += (currentLine ? ' ' : '') + word;
    }
  }
  if (currentLine.trim()) lines.push(currentLine.trim());

  return lines.map(line =>
    `<span class="ocms-line-mask"><span class="ocms-line">${escapeHtml(line)}</span></span>`
  ).join('\n          ');
}

// ===========================================
// RENDERERS
// ===========================================

function renderTextCta(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow  = String(d.eyebrow  ?? '');
  const heading  = String(d.heading  ?? '');
  const ctaText  = d.ctaText  ? String(d.ctaText)  : '';
  const ctaUrl   = d.ctaUrl   ? String(d.ctaUrl)   : '#';
  const heading2 = String(d.heading2 ?? '');
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. Coexists safely alongside this section's own
  // dedicated text-cta/reveal.ts line-mask reveal and ocms-anim-fade spots
  // (different elements/properties; see resolveAnimationClass's own doc
  // comment for why an active CSS Animation always wins regardless).
  const animationClass = resolveAnimationClass(ctx.props);

  if (!heading2) {
    return `<section class="ocms-text-cta ocms-feature">
  <div class="ocms-text-cta__inner${animationClass}">
    ${eyebrow ? `<div class="ocms-feature-eyebrow ocms-text-cta__eyebrow ocms-anim-fade">${escapeHtml(eyebrow)}</div>` : ''}
    <div class="ocms-feature-heading ocms-text-cta__heading">
      ${wrapInLineMasks(heading, 30)}
    </div>
    ${ctaText ? `<div class="ocms-text-cta__btn ocms-anim-fade"><a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-feature-btn">${escapeHtml(ctaText)}</a></div>` : ''}
  </div>
</section>`;
  }

  const eyebrow2 = String(d.eyebrow2 ?? '');
  const ctaText2 = d.ctaText2 ? String(d.ctaText2) : '';
  const ctaUrl2  = d.ctaUrl2  ? String(d.ctaUrl2)  : '#';
  const uid = Math.random().toString(36).slice(2, 8);
  const cls = `ocms-tc-${uid}`;
  const tl  = `--tc-tl-${uid}`;

  // 200vh section, 300vh cover span:
  //   sticky locks at cover 33% (100/300), unlocks at cover 67% (200/300).
  // Panel 1: visible immediately — no animation, just there on scroll.
  // Panel 2: fades+rises in 21vh after lock (cover 40%→50%), page releases 49vh later.
  // view-timeline set via inline style on section to override --feature-text-cta.
  const inlineCSS = [
    `.${cls} .ocms-text-cta__panel--2 { animation: ocms-tc-panel-in linear both; animation-timeline: ${tl}; animation-range: cover 40% cover 50%; }`,
    `@supports not (animation-timeline: view()) { .${cls} .ocms-text-cta__panel--1 { display: none; } .${cls} .ocms-text-cta__panel--2 { animation: none; opacity: 1; transform: none; } }`,
  ].join('\n');

  const panel = (e: string, h: string, ct: string, cu: string) => `<div class="ocms-text-cta__inner${animationClass}">
      ${e ? `<div class="ocms-feature-eyebrow ocms-text-cta__eyebrow">${escapeHtml(e)}</div>` : ''}
      <div class="ocms-feature-heading ocms-text-cta__heading">${escapeHtml(h)}</div>
      ${ct ? `<div class="ocms-text-cta__btn"><a href="${escapeHtml(safeHref(cu))}" class="ocms-feature-btn">${escapeHtml(ct)}</a></div>` : ''}
    </div>`;

  return `<style>${inlineCSS}</style>
<section class="ocms-text-cta ocms-text-cta--multi ocms-feature ${cls}" style="view-timeline: ${tl} block;">
  <div class="ocms-text-cta__sticky">
    <div class="ocms-text-cta__panel ocms-text-cta__panel--1">
      ${panel(eyebrow, heading, ctaText, ctaUrl)}
    </div>
    <div class="ocms-text-cta__panel ocms-text-cta__panel--2">
      ${panel(eyebrow2, heading2, ctaText2, ctaUrl2)}
    </div>
  </div>
</section>`;
}

interface ProductItem { title: string; imageUrl?: string; imageAssetId?: string; url?: string; }

function renderProductGrid(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const description = String(d.description ?? '');
  const ctaText = d.ctaText ? String(d.ctaText) : '';
  const ctaUrl = d.ctaUrl ? String(d.ctaUrl) : '#';
  const items = (d.items ?? []) as ProductItem[];
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. See hero.ts for the full rationale.
  const animationClass = resolveAnimationClass(ctx.props);

  // Render up to PRODUCT_GRID_LAYOUT.cards.length items (currently 12) in
  // the cascading grid — was a hardcoded 8 until 2026-09-16, when the
  // layout itself grew past 8 cards; slicing by the real card count
  // instead of a stale literal keeps this in sync automatically.
  const gridItems = items.slice(0, PRODUCT_GRID_LAYOUT.cards.length);

  // Title lives INSIDE its own card again (2026-09-17, Max: "put the
  // 'custom chairs' text back where it was suppose to be... you have to
  // change the z-index on the cards. that's the real fix") — a separate
  // titles-overlay layer (tried the same session) is no longer needed:
  // each card's own explicit z-index (see product-grid/css.ts's
  // generateLayoutCSS) already guarantees an earlier card's title is
  // never painted over by a later, overlapping card's photo.
  const itemsHtml = gridItems.map((item) => {
    const src = item.imageUrl || (item.imageAssetId ? ctx.resolveAsset(item.imageAssetId) : '');
    return `<a href="${escapeHtml(safeHref(item.url || '#'))}" class="ocms-product-grid__item">
        ${src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(item.title)}" loading="${'lazy'}" />` : ''}
        <div class="ocms-product-grid__item-title">${escapeHtml(item.title)}</div>
      </a>`;
  }).join('\n      ');

  return `<section class="ocms-product-grid ocms-feature">
  <div class="ocms-product-grid__inner${animationClass}">
    ${eyebrow ? `<div class="ocms-feature-eyebrow ocms-product-grid__eyebrow">${escapeHtml(eyebrow)}</div>` : ''}
    <div class="ocms-product-grid__content ocms-anim-fade">
      ${description ? `<p class="ocms-product-grid__desc">${sanitizeBodyHtml(description)}</p>` : ''}
      ${ctaText ? `<a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-feature-btn ocms-feature-btn--filled">${escapeHtml(ctaText)}</a>` : ''}
    </div>
    <div class="ocms-product-grid__grid">
      ${itemsHtml}
    </div>
  </div>
</section>`;
}

function renderShowroom(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const heading = String(d.heading ?? '');
  const details = String(d.details ?? '');
  const detailsLabel = String(d.detailsLabel ?? '');
  const ctaText = d.ctaText ? String(d.ctaText) : '';
  const ctaUrl = d.ctaUrl ? String(d.ctaUrl) : '#';
  const imageUrl = d.imageUrl ? String(d.imageUrl) : '';
  const imageAssetId = d.imageAssetId ? String(d.imageAssetId) : '';
  const src = imageUrl || (imageAssetId ? ctx.resolveAsset(imageAssetId) : '');
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. Coexists safely alongside this section's own
  // dedicated SHOWROOM_CHOREOGRAPHY (showroom-banner/choreography.ts,
  // css.ts — untouched) since it targets .ocms-showroom__content, the
  // parent of the col-left/col-right elements the choreography animates.
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-showroom ocms-feature">
  ${eyebrow ? `<div class="ocms-feature-eyebrow ocms-showroom__eyebrow">${escapeHtml(eyebrow)}</div>` : ''}
  <div class="ocms-showroom__sticky">
    <div class="ocms-showroom__border"></div>
    <div class="ocms-showroom__content${animationClass}">
      <div class="ocms-showroom__col-left">
        <div class="ocms-showroom__heading ocms-feature-heading">
          ${wrapInLineMasks(heading, 35)}
        </div>
      </div>
      <div class="ocms-showroom__col-right">
        ${detailsLabel ? `<div class="ocms-showroom__details-label">${escapeHtml(detailsLabel)}</div>` : ''}
        ${details ? `<p class="ocms-showroom__details">${escapeHtml(details)}</p>` : ''}
        ${ctaText ? `<div class="ocms-showroom__btn"><a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-feature-btn">${escapeHtml(ctaText)}</a></div>` : ''}
      </div>
    </div>
    ${src ? `<div class="ocms-showroom__media"><img src="${escapeHtml(src)}" alt="${escapeHtml(heading)}" loading="lazy" /></div>` : ''}
  </div>
</section>`;
}

function renderDuoImages(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const image1Url = String(d.image1Url ?? '');
  const image2Url = String(d.image2Url ?? '');
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. Coexists safely alongside this section's own
  // dedicated DUO_PARALLAX (duo-images/parallax.ts, css.ts — untouched)
  // since that targets the individual .ocms-duo__img elements, not
  // their shared .ocms-duo__inner parent.
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-duo ocms-feature">
  <div class="ocms-duo__inner${animationClass}">
    <div class="ocms-duo__img">${image1Url ? `<img src="${escapeHtml(image1Url)}" alt="" loading="lazy" />` : ''}</div>
    <div class="ocms-duo__img">${image2Url ? `<img src="${escapeHtml(image2Url)}" alt="" loading="lazy" />` : ''}</div>
  </div>
</section>`;
}

interface FeaturedProjectItem {
  title: string;
  url?: string;
  imageUrl?: string;
  imageAssetId?: string;
  tags?: string[];
}

function renderFeaturedProjects(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? 'Featured Projects');
  const heading = String(d.heading ?? '');
  const ctaText = d.ctaText ? String(d.ctaText) : '';
  const ctaUrl = d.ctaUrl ? String(d.ctaUrl) : '#';
  const items = (d.items ?? []) as FeaturedProjectItem[];
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. Coexists safely alongside this section's own
  // custom FEATURED_PROJECTS_REVEAL (featured-projects/reveal.ts —
  // untouched) since that drives the heading's line-mask, a descendant.
  const animationClass = resolveAnimationClass(ctx.props);

  // Arrow SVG (outline → diamond motif) matches the reference design button
  const btnArrow = `<svg class="ocms-featured-projects__arrow-icon" viewBox="0 0 14 11" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M0.6 0V6H13.1" stroke="currentColor" stroke-width="1.2"/><rect x="9.189" y="2.225" width="5.56" height="5.56" transform="rotate(45 9.189 2.225)" stroke="currentColor" stroke-width="1.2"/></svg>`;
  const rowArrow = `<svg class="ocms-featured-projects__row-arrow" viewBox="0 0 15 11" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M1.18 0V5.528h10.8L9.184 2.862l-.064-.06.06-.066.653-.707.062-.067.067.062 4.19 4.001.068.064-.068.066-4.19 4-.067.062-.062-.067-.653-.707-.06-.065.064-.061 2.795-2.666H0V0h1.18Z"/></svg>`;

  const rowsHtml = items.map((item) => {
    const src = item.imageUrl || (item.imageAssetId ? ctx.resolveAsset(item.imageAssetId) : '');
    const tagsHtml = (item.tags ?? [])
      .map((t) => `<span class="ocms-featured-projects__tag">${escapeHtml(t)}</span>`)
      .join('');
    return `<a href="${escapeHtml(safeHref(item.url || '#'))}" class="ocms-featured-projects__row">
        <h3 class="ocms-featured-projects__row-title">${escapeHtml(item.title)}</h3>
        <div class="ocms-featured-projects__row-tags">${tagsHtml}</div>
        ${rowArrow}
        ${src ? `<div class="ocms-featured-projects__preview"><img src="${escapeHtml(src)}" alt="" loading="lazy" /></div>` : ''}
      </a>`;
  }).join('\n      ');

  return `<section class="ocms-featured-projects ocms-feature">
  <div class="ocms-featured-projects__inner${animationClass}">
    <div class="ocms-featured-projects__header">
      <div class="ocms-feature-eyebrow ocms-featured-projects__eyebrow">${escapeHtml(eyebrow)}</div>
      <div class="ocms-featured-projects__content">
        <div class="ocms-feature-heading ocms-featured-projects__heading">
          ${wrapInLineMasks(heading, 32)}
        </div>
        ${ctaText ? `<div class="ocms-featured-projects__cta ocms-anim-fade">
          <a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-feature-btn ocms-feature-btn--filled">
            ${btnArrow}
            ${escapeHtml(ctaText)}
          </a>
        </div>` : ''}
      </div>
    </div>
    <div class="ocms-featured-projects__rows">
      ${rowsHtml}
    </div>
  </div>
</section>`;
}

interface ClientStoryItem {
  quote: string;
  name: string;
  role?: string;
  photoUrl?: string;
  photoAssetId?: string;
}

function renderClientStory(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? 'Client Stories');
  const items: ClientStoryItem[] = Array.isArray(d.items) && d.items.length
    ? (d.items as ClientStoryItem[])
    : [{
      quote: String(d.quote ?? ''),
      name: String(d.name ?? ''),
      role: String(d.role ?? ''),
      photoUrl: d.photoUrl ? String(d.photoUrl) : undefined,
      photoAssetId: d.photoAssetId ? String(d.photoAssetId) : undefined,
    }];
  const capped = items.slice(0, 5);
  const n = capped.length;
  // Unique class + timeline name so multiple instances on a page don't collide.
  const uid = Math.random().toString(36).slice(2, 8);
  const cls = `ocms-cs-${uid}`;
  const tl  = `--cs-tl-${uid}`;
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. Applied to .ocms-client-story__inner, a
  // different element than the per-review .ocms-client-story__block
  // nth-child scroll-carousel animations above — additive, no collision.
  const animationClass = resolveAnimationClass(ctx.props);

  // cover-range math:
  //   section height = (n+1)*100vh  →  total cover range = (n+2)*100vh
  //   review i (1-indexed): cover [i/(n+2), (i+1)/(n+2)] × 100%
  const D = n + 2;
  const pct = (x: number) => (x / D * 100).toFixed(2);

  const inlineCSS = [
    `.${cls} { view-timeline: ${tl} block; height: ${(n + 1) * 100}vh; height: ${(n + 1) * 100}dvh; }`,
    ...capped.map((_, i) => {
      const isLast = i === n - 1;
      const isFirst = i === 0;
      const rawS = parseFloat(pct(i + 1));
      const s = isFirst ? Math.max(0, rawS - 3).toFixed(2) : pct(i + 1);
      const e = pct(i + 2);
      const blockAnim = isFirst ? 'ocms-cs-in-first' : isLast ? 'ocms-cs-in-last' : 'ocms-cs-in';
      return [
        `.${cls} .ocms-client-story__block:nth-child(${i + 1}) { animation: ${blockAnim} linear both; animation-timeline: ${tl}; animation-range: cover ${s}% cover ${e}%; }`,
        `.${cls} .ocms-client-story__dot:nth-child(${i + 1}) { animation: ${isLast ? 'ocms-cs-dot-last' : 'ocms-cs-dot'} linear both; animation-timeline: ${tl}; animation-range: cover ${s}% cover ${e}%; }`,
      ].join('\n');
    }),
  ].join('\n');

  const blocks = capped.map((item) => {
    const src = item.photoUrl || (item.photoAssetId ? ctx.resolveAsset(item.photoAssetId) : '');
    return `<div class="ocms-client-story__block">
        ${src ? `<div class="ocms-client-story__photo"><img src="${escapeHtml(src)}" alt="${escapeHtml(item.name)}" loading="lazy" /></div>` : ''}
        <div class="ocms-client-story__quote ocms-feature-heading">
          <span class="ocms-client-story__quote-mark" aria-hidden="true">&ldquo;</span>${wrapInLineMasks(item.quote, Number.POSITIVE_INFINITY)}
        </div>
        <div class="ocms-client-story__author">
          <span class="ocms-client-story__name">${escapeHtml(item.name)}</span>
          ${item.role ? `<span class="ocms-client-story__role">${escapeHtml(item.role)}</span>` : ''}
        </div>
      </div>`;
  }).join('');

  const dots = capped.map(() => `<span class="ocms-client-story__dot"></span>`).join('');

  return `<style>${inlineCSS}</style>
<section class="ocms-client-story ${cls} ocms-feature">
  <div class="ocms-client-story__sticky">
    <div class="ocms-client-story__inner${animationClass}">
      <div class="ocms-client-story__header">
        <div class="ocms-feature-eyebrow ocms-client-story__eyebrow">${escapeHtml(eyebrow)}</div>
        <div class="ocms-client-story__dots">${dots}</div>
      </div>
      <div class="ocms-client-story__blocks">${blocks}</div>
    </div>
  </div>
</section>`;
}

// Built-in decorative SVG line-art for the final-cta's right side.
// Closely follows the reference design's banner-cta-svg geometry but with
// stroke-dasharray removed (no draw-in animation here — the reveal
// comes from the heading's line-mask animation). Author can override
// by passing decoration=false.
const FINAL_CTA_DEFAULT_SVG = `<svg viewBox="0 0 428 610" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M239.6 -1.5L0.6 118V610.5" stroke="currentColor" stroke-width="1.2"/>
  <path d="M427.6 224.5L283.1 296.5V611M427.6 535L281.1 611" stroke="currentColor" stroke-width="1.2"/>
</svg>`;

function renderFinalCta(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const heading = String(d.heading ?? '');
  const ctaText = d.ctaText ? String(d.ctaText) : '';
  const ctaUrl = d.ctaUrl ? String(d.ctaUrl) : '#';
  const secondaryCtaText = d.secondaryCtaText ? String(d.secondaryCtaText) : '';
  const secondaryCtaUrl = d.secondaryCtaUrl ? String(d.secondaryCtaUrl) : '#';
  // decoration: false to disable; string to provide custom SVG;
  // undefined or true uses the built-in default matching the reference design.
  const decorationRaw = d.decoration;
  const decoration = decorationRaw === false
    ? ''
    : (typeof decorationRaw === 'string' && /^\s*<svg[\s>]/i.test(decorationRaw) && /^<svg[\s>]/.test(sanitizeInlineSvg(decorationRaw)))
      ? sanitizeInlineSvg(decorationRaw)
      : FINAL_CTA_DEFAULT_SVG;
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. Coexists safely alongside this section's own
  // custom FINAL_CTA_REVEAL (final-cta/reveal.ts — untouched) since that
  // drives the heading's line-mask, a descendant of __inner. __inner's own
  // overflow:hidden (unchanged — a purely visual clip of the decorative
  // SVG) does not redirect this class's animation-timeline:view() source:
  // only ANCESTORS of the animated element matter per spec, and __inner
  // is the element itself, not an ancestor of it.
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-final-cta ocms-feature">
  <div class="ocms-final-cta__inner${animationClass}">
    ${eyebrow ? `<div class="ocms-feature-eyebrow ocms-final-cta__eyebrow ocms-anim-fade">${escapeHtml(eyebrow)}</div>` : ''}
    <div class="ocms-feature-heading ocms-final-cta__heading">
      ${wrapInLineMasks(heading)}
    </div>
    <div class="ocms-final-cta__actions ocms-anim-fade">
      ${ctaText ? `<a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-feature-btn ocms-feature-btn--filled">${escapeHtml(ctaText)}</a>` : ''}
      ${secondaryCtaText ? `<a href="${escapeHtml(safeHref(secondaryCtaUrl))}" class="ocms-feature-btn">${escapeHtml(secondaryCtaText)}</a>` : ''}
    </div>
    ${decoration ? `<div class="ocms-final-cta__decoration" aria-hidden="true">${decoration}</div>` : ''}
  </div>
</section>`;
}

function renderManifesto(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const lead = String(d.lead ?? '');
  const heading = String(d.heading ?? '');
  const ctaText = d.ctaText ? String(d.ctaText) : '';
  const ctaUrl = d.ctaUrl ? String(d.ctaUrl) : '#';
  // "dark" variant inverts fg/bg to match the reference design /about page.
  // Defaults to "cream" (light bg).
  const variant = d.variant === 'dark' ? 'dark' : 'cream';
  const sectionClass = `ocms-manifesto ocms-feature${variant === 'dark' ? ' ocms-manifesto--dark' : ''}`;
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. See hero.ts for the full rationale.
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="${sectionClass}">
  ${eyebrow ? `<div class="ocms-feature-eyebrow ocms-manifesto__eyebrow">${escapeHtml(eyebrow)}</div>` : ''}
  <div class="ocms-manifesto__inner${animationClass}">
    ${lead ? `<p class="ocms-manifesto__lead">${escapeHtml(lead)}</p>` : ''}
    <h2 class="ocms-manifesto__heading">
      ${wrapInLineMasks(heading)}
    </h2>
    ${ctaText ? `<div class="ocms-manifesto__cta-row ocms-anim-fade"><a href="${escapeHtml(safeHref(ctaUrl))}" class="ocms-feature-btn">${escapeHtml(ctaText)}</a></div>` : ''}
  </div>
</section>`;
}

interface AwardItem { name: string; logoUrl?: string; logoAssetId?: string; url?: string; }

function renderAwards(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const heading = String(d.heading ?? '');
  const items = (d.items ?? []) as AwardItem[];
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. .ocms-awards (section root) was fixed
  // overflow:hidden → overflow:clip above so this class's
  // animation-timeline:view() sources from the document, not the
  // section root — see the CSS comment there.
  const animationClass = resolveAnimationClass(ctx.props);

  const renderItem = (item: AwardItem) => {
    const src = item.logoUrl || (item.logoAssetId ? ctx.resolveAsset(item.logoAssetId) : '');
    const content = src
      ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(item.name)}" loading="lazy" />`
      : `<span class="ocms-awards__item--text">${escapeHtml(item.name)}</span>`;
    const itemClass = src ? 'ocms-awards__item' : 'ocms-awards__item ocms-awards__item--text';
    return item.url
      ? `<a href="${escapeHtml(safeHref(item.url))}" class="${itemClass}" rel="noopener" target="_blank">${content}</a>`
      : `<div class="${itemClass}">${content}</div>`;
  };
  // Duplicate the items for a seamless CSS marquee loop
  // (translateX(0) → translateX(-50%) shifts exactly one full copy).
  const track = items.map(renderItem).join('') + items.map(renderItem).join('');

  return `<section class="ocms-awards ocms-feature">
  <div class="ocms-awards__inner${animationClass}">
    ${eyebrow ? `<div class="ocms-feature-eyebrow ocms-awards__eyebrow">${escapeHtml(eyebrow)}</div>` : ''}
    ${heading ? `<h2 class="ocms-feature-heading ocms-awards__heading">${wrapInLineMasks(heading, 30)}</h2>` : ''}
    <div class="ocms-awards__marquee" aria-label="Awards and press">
      <div class="ocms-awards__track" aria-hidden="true">${track}</div>
    </div>
  </div>
</section>`;
}

function renderImageHeader(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const heading = String(d.heading ?? '');
  const imageUrl = String(d.imageUrl ?? '');
  const imageAssetId = String(d.imageAssetId ?? '');
  const src = imageUrl || (imageAssetId ? ctx.resolveAsset(imageAssetId) : '');
  const safeBg = sanitizeCssUrl(src);
  const style = safeBg ? ` style="--ocms-image-header-bg: url('${safeBg}')"` : '';
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. .ocms-image-header (section root) was fixed
  // overflow:hidden → overflow:clip above so this class's
  // animation-timeline:view() sources from the document, not the
  // section root — see the CSS comment there.
  const animationClass = resolveAnimationClass(ctx.props);

  // breadcrumbs, 2026-10-01 (Max: "let's turn the eyebrow into
  // breadcrumbs") — an optional ordered trail that REPLACES the eyebrow
  // when present (not alongside it; "turn X into Y" was literal), falling
  // back to the original eyebrow behavior when absent/empty so the
  // Showroom page's own existing usage (a plain eyebrow, no breadcrumbs
  // prop) renders byte-identical to before. Same array-prop pattern as
  // next-steps-grid's `items` (custom-sections.ts): Array.isArray guard,
  // per-entry String() coercion, escapeHtml on every interpolated field
  // including the href. A crumb with a `url` renders as a real link; one
  // without (the current page, normally the LAST entry) renders as plain
  // text via aria-current="page" rather than a dead/self-referencing
  // link. Entries with no real text are dropped rather than rendered as
  // an empty link/separator.
  const rawBreadcrumbs = Array.isArray(d.breadcrumbs) ? (d.breadcrumbs as Array<{ text?: unknown; url?: unknown }>) : [];
  const breadcrumbs = rawBreadcrumbs
    .map((c) => ({ text: c.text ? String(c.text) : '', url: c.url ? String(c.url) : '' }))
    .filter((c) => c.text);
  const breadcrumbsHtml = breadcrumbs.length
    ? `<nav class="ocms-image-header__breadcrumbs" aria-label="Breadcrumb">${breadcrumbs
        .map((c, i) => {
          const sep = i > 0 ? '<span class="ocms-image-header__breadcrumb-sep" aria-hidden="true">/</span>' : '';
          const item = c.url
            ? `<a href="${escapeHtml(safeHref(c.url))}">${escapeHtml(c.text)}</a>`
            : `<span aria-current="page">${escapeHtml(c.text)}</span>`;
          return `${sep}${item}`;
        })
        .join('')}</nav>`
    : '';

  return `<section class="ocms-image-header ocms-feature"${style}>
  <div class="ocms-image-header__inner${animationClass}">
    ${breadcrumbs.length ? breadcrumbsHtml : eyebrow ? `<div class="ocms-feature-eyebrow ocms-image-header__eyebrow">${escapeHtml(eyebrow)}</div>` : ''}
    <h1 class="ocms-image-header__heading">${escapeHtml(heading)}</h1>
  </div>
</section>`;
}

interface FaqItem { question: string; answer: string; }
interface FaqGroup { title: string; items: FaqItem[]; }
const FAQ_MAX_GROUPS = 6;

function renderFaqFeature(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? 'FAQ');
  const heading = String(d.heading ?? '');
  // `item.answer` (FaqEntry.answer, or a generic slot editor's freeform
  // items[].answer prop — see sanitizeRichText's own header for why both
  // paths converge here) is now real, owner-authored rich HTML (links,
  // basic formatting, images), not plain text, so it is SANITIZED, not
  // escaped: escaping would show a visitor the literal text "<a href=...>"
  // instead of a working link. sanitizeRichText() strips everything
  // outside its allowlist regardless of which write path this value came
  // from, so it is safe to trust as HTML from here on. `d.items` is only
  // typed as FaqItem[] via an `as` cast on data that's ultimately
  // `unknown` — a preview/editor call site isn't guaranteed to match the
  // real DB shape exactly, hence the String(...) coercion before
  // sanitizing.
  const items = ((d.items ?? []) as FaqItem[]).map(item => ({
    question: String(item.question ?? ''),
    answer: sanitizeRichText(String(item.answer ?? '')),
  }));
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. See hero.ts for the full rationale.
  const animationClass = resolveAnimationClass(ctx.props);

  const renderItems = (list: { question: string; answer: string }[]) => list
    .map(
      (item) => `
      <details class="ocms-faq__item">
        <summary>${escapeHtml(item.question)}</summary>
        <div class="ocms-faq__body">${item.answer}</div>
      </details>`,
    )
    .join('');
  const itemsHtml = renderItems(items);

  // Topic tabs: radio inputs come first so the :checked sibling selectors
  // in the CSS can show one panel at a time with no JavaScript.
  const rawGroups = (Array.isArray(d.groups) ? d.groups : []).filter(
    (g): g is FaqGroup => typeof g === 'object' && g !== null,
  );
  if (rawGroups.length > FAQ_MAX_GROUPS) {
    console.warn(`faq-feature: ${rawGroups.length} topics supplied, only the first ${FAQ_MAX_GROUPS} are shown`, { slot: ctx.slotName });
  }
  const groups = rawGroups.slice(0, FAQ_MAX_GROUPS).map((g) => ({
    title: String(g.title ?? ''),
    items: (Array.isArray(g.items) ? (g.items as FaqItem[]) : []).map(item => ({
      question: String(item?.question ?? ''),
      answer: sanitizeRichText(String(item?.answer ?? '')),
    })),
  }));
  const tabName = `faq-topic-${ctx.slotName.replace(/[^A-Za-z0-9_-]/g, '-')}`;
  const tabsHtml = groups.length === 0 ? '' : `<div class="ocms-faq__tabs">
      ${groups.map((_, i) => `<input type="radio" class="ocms-faq__tab-input" name="${escapeHtml(tabName)}" id="${escapeHtml(tabName)}-${i}" aria-label="${escapeHtml(groups[i].title)}"${i === 0 ? ' checked' : ''} />`).join('\n      ')}
      <nav class="ocms-faq__tab-list" aria-label="FAQ topics">${groups.map((g, i) => `<label for="${escapeHtml(tabName)}-${i}">${escapeHtml(g.title)}</label>`).join('')}</nav>
      ${groups.map(g => {
        const half = Math.ceil(g.items.length / 2);
        return `<div class="ocms-faq__panel"><div class="ocms-faq__cols"><div class="ocms-faq__col">${renderItems(g.items.slice(0, half))}</div><div class="ocms-faq__col">${renderItems(g.items.slice(half))}</div></div></div>`;
      }).join('\n      ')}
    </div>`;

  // The no-JS ask-a-question widget (Task #113) — this is the real
  // FAQ section placed on the live homepage (component id 'faq-feature'),
  // found live 2026-09-24: the widget was originally built and verified
  // against ../faq.ts's `faq-accordion` sibling alone, since that's the
  // section Task #111's own dashboard editor spec targets, but the real
  // homepage FAQ slot uses this section instead. Shared structure (form
  // target, iframe naming, escaping) via ./shared/faq-ask-widget/render.ts
  // — this section supplies its own reference-styled CSS below.
  const askWidgetHtml = d.showAskWidget === false ? '' : renderFaqAskWidget(ctx);

  return `<section class="ocms-faq ocms-feature">
  <div class="ocms-faq__inner${animationClass}">
    ${eyebrow ? `<div class="ocms-feature-eyebrow ocms-faq__eyebrow">${escapeHtml(eyebrow)}</div>` : ''}
    ${heading ? `<h2 class="ocms-faq__heading">${escapeHtml(heading)}</h2>` : ''}
    ${tabsHtml || `<div class="ocms-faq__list">${itemsHtml}</div>`}
    ${askWidgetHtml}
  </div>
</section>`;
}

interface ContactDetailsBlock { label: string; body: string; }
interface ContactDetailsRow { title: string; blocks: ContactDetailsBlock[]; }

function renderContactDetails(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const rows = (d.rows ?? []) as ContactDetailsRow[];
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. See hero.ts for the full rationale.
  const animationClass = resolveAnimationClass(ctx.props);

  const rowsHtml = rows
    .map((row) => {
      const blocksHtml = row.blocks
        .map((b) => `<div class="ocms-contact-details__block">${sanitizeBodyHtml(String(b.body ?? ''))}</div>`)
        .join('');
      return `
      <div class="ocms-contact-details__row">
        <div class="ocms-feature-eyebrow ocms-contact-details__label">${escapeHtml(row.title)}</div>
        <div class="ocms-contact-details__blocks">${blocksHtml}</div>
      </div>`;
    })
    .join('');

  return `<section class="ocms-contact-details ocms-feature">
  <div class="ocms-contact-details__inner${animationClass}">
    ${rowsHtml}
  </div>
</section>`;
}

interface FounderItem { name: string; role: string; imageUrl?: string; imageAssetId?: string; }

function renderFounders(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const intro = String(d.intro ?? '');
  const items = (d.items ?? []) as FounderItem[];
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. See hero.ts for the full rationale.
  const animationClass = resolveAnimationClass(ctx.props);

  const blocksHtml = items
    .map((item) => {
      const src = item.imageUrl || (item.imageAssetId ? ctx.resolveAsset(item.imageAssetId) : '');
      return `
      <div class="ocms-founders__block">
        <div class="ocms-founders__image">
          ${src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(item.name)}" loading="lazy" />` : ''}
        </div>
        <h3 class="ocms-founders__name">${escapeHtml(item.name)}</h3>
        <p class="ocms-founders__role">${escapeHtml(item.role)}</p>
      </div>`;
    })
    .join('');

  return `<section class="ocms-founders ocms-feature">
  <div class="ocms-founders__inner${animationClass}">
    ${eyebrow ? `<div class="ocms-feature-eyebrow ocms-founders__eyebrow">${escapeHtml(eyebrow)}</div>` : ''}
    ${intro ? `<p class="ocms-founders__intro">${escapeHtml(intro)}</p>` : ''}
    <div class="ocms-founders__blocks">${blocksHtml}</div>
  </div>
</section>`;
}

interface TextBlockItem { title: string; body: string; }

function renderTextBlocks(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const heading = String(d.heading ?? '');
  const items = (d.items ?? []) as TextBlockItem[];
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. See hero.ts for the full rationale.
  const animationClass = resolveAnimationClass(ctx.props);

  const blocksHtml = items
    .map(
      (item) => `
      <div class="ocms-text-blocks__block">
        <h3 class="ocms-text-blocks__title">${escapeHtml(item.title)}</h3>
        <div class="ocms-text-blocks__body">${sanitizeBodyHtml(String(item.body ?? ''))}</div>
      </div>`,
    )
    .join('');

  return `<section class="ocms-text-blocks ocms-feature">
  <div class="ocms-text-blocks__inner${animationClass}">
    ${eyebrow ? `<div class="ocms-feature-eyebrow ocms-text-blocks__eyebrow">${escapeHtml(eyebrow)}</div>` : ''}
    ${heading ? `<h2 class="ocms-text-blocks__heading">${escapeHtml(heading)}</h2>` : ''}
    <div class="ocms-text-blocks__list">${blocksHtml}</div>
  </div>
</section>`;
}

function renderAsset(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const imageUrl = String(d.imageUrl ?? '');
  const imageAssetId = String(d.imageAssetId ?? '');
  const src = imageUrl || (imageAssetId ? ctx.resolveAsset(imageAssetId) : '');
  const alt = String(d.imageAlt ?? '');
  if (!src) return '';
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. See hero.ts for the full rationale.
  const animationClass = resolveAnimationClass(ctx.props);
  return `<section class="ocms-asset ocms-feature">
  <div class="ocms-asset__image${animationClass}">
    <img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" />
  </div>
</section>`;
}

function renderTextAsset(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const body = sanitizeBodyHtml(String(d.body ?? d.content ?? ''));
  const imageUrl = String(d.imageUrl ?? '');
  const imageAssetId = String(d.imageAssetId ?? '');
  const src = imageUrl || (imageAssetId ? ctx.resolveAsset(imageAssetId) : '');
  const alt = String(d.imageAlt ?? '');
  const rawLayout = String(d.layout ?? 'image-right');
  const layout = rawLayout === 'image-left' ? 'image-left' : 'image-right';
  const variant = d.variant === 'dark' ? 'dark' : 'cream';
  const darkClass = variant === 'dark' ? ' ocms-text-asset--dark' : '';
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. Applied to the text half (mirrors hero.ts's
  // hero-split precedent — never the raw image half). __text's sibling
  // __image has its own overflow:hidden (image-crop clip), which is not
  // an ancestor of __text, so it does not redirect this class's
  // animation-timeline:view() source.
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-text-asset ocms-text-asset--${layout}${darkClass} ocms-feature">
  <div class="ocms-text-asset__inner">
    <div class="ocms-text-asset__text${animationClass}">
      ${eyebrow ? `<div class="ocms-feature-eyebrow ocms-text-asset__eyebrow">${escapeHtml(eyebrow)}</div>` : ''}
      <div class="ocms-text-asset__body">${body}</div>
    </div>
    <div class="ocms-text-asset__image">
      ${src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" />` : ''}
    </div>
  </div>
</section>`;
}

function renderTextBlock(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const label = String(d.label ?? d.eyebrow ?? '');
  const heading = String(d.heading ?? '');
  // Rich HTML content. Trust the caller; the CMS pipeline sanitizes
  // upstream via @ordinatio/email's sanitize-html.
  const richHtml = sanitizeBodyHtml(String(d.content ?? d.bodyHtml ?? ''));
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. See hero.ts for the full rationale.
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-text-block ocms-feature">
  <div class="ocms-text-block__inner${animationClass}">
    ${label ? `<div class="ocms-feature-eyebrow ocms-text-block__label">${escapeHtml(label)}</div>` : ''}
    ${heading ? `<h2 class="ocms-text-block__heading">${escapeHtml(heading)}</h2>` : ''}
    <div class="ocms-text-block__column">
      <div class="ocms-text-block__richtext">${richHtml}</div>
    </div>
  </div>
</section>`;
}

function renderTextHeader(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const heading = String(d.heading ?? '');
  const rawLayout = String(d.layout ?? 'centered');
  const layout = rawLayout === 'left' ? 'left' : 'centered';
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. Coexists safely alongside this section's own
  // custom TEXT_HEADER_REVEAL (text-header/reveal.ts — untouched) since
  // that drives the heading's line-mask, a descendant of __inner.
  const animationClass = resolveAnimationClass(ctx.props);

  return `<section class="ocms-text-header ocms-text-header--${layout} ocms-feature">
  <div class="ocms-text-header__inner${animationClass}">
    ${eyebrow ? `<div class="ocms-feature-eyebrow ocms-text-header__eyebrow ocms-anim-fade">${escapeHtml(eyebrow)}</div>` : ''}
    <h1 class="ocms-feature-heading ocms-text-header__heading">
      ${wrapInLineMasks(heading)}
    </h1>
  </div>
</section>`;
}

const TEAM_ARROW_SVG = `<svg viewBox="0 0 14 9" fill="none" xmlns="http://www.w3.org/2000/svg" width="14" height="9" aria-hidden="true"><path d="M0 3.56641L10.7969 3.56641L8.00488 0.900391L7.94043 0.839844L8.00098 0.774414L8.65332 0.0673828L8.71484 0L8.78125 0.0625L12.9727 4.06348L13.04 4.12793L12.9727 4.19336L8.78125 8.19336L8.71484 8.25586L8.65332 8.18848L8.00098 7.48145L7.94043 7.41602L8.00488 7.35547L10.7969 4.69043L0 4.69043L0 3.56641Z" fill="currentColor"/></svg>`;

interface TeamItem {
  name: string;
  role: string;
  imageUrl?: string;
  imageAssetId?: string;
  imageAlt?: string;
  imageOrientation?: 'portrait' | 'landscape';
}

function renderTeam(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const heading = String(d.heading ?? '');
  const items = (d.items ?? []) as TeamItem[];
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. See hero.ts for the full rationale.
  const animationClass = resolveAnimationClass(ctx.props);

  const cardsHtml = items
    .map((item) => {
      const src = item.imageUrl || (item.imageAssetId ? ctx.resolveAsset(item.imageAssetId) : '');
      const orient = item.imageOrientation === 'landscape' ? 'landscape' : 'portrait';
      return `
    <div class="ocms-team__block ocms-team__block--${orient}">
      ${src ? `<img class="ocms-team__image" src="${escapeHtml(src)}" alt="${escapeHtml(item.imageAlt ?? item.name)}" loading="lazy" />` : ''}
      <h3 class="ocms-team__name">${escapeHtml(item.name)}</h3>
      <p class="ocms-team__role">${escapeHtml(item.role)}</p>
    </div>`;
    })
    .join('');

  return `<section class="ocms-team ocms-feature">
  <div class="ocms-team__container${animationClass}">
    <div class="ocms-team__head">
      ${eyebrow ? `<h2 class="ocms-feature-eyebrow ocms-team__eyebrow">${escapeHtml(eyebrow)}</h2>` : ''}
      ${heading ? `<div class="ocms-team__heading">${escapeHtml(heading)}</div>` : ''}
      <div class="ocms-team__arrow-nav" aria-hidden="true">
        <button class="ocms-team__button ocms-team__button--prev" tabindex="-1">${TEAM_ARROW_SVG}</button>
        <button class="ocms-team__button" tabindex="-1">${TEAM_ARROW_SVG}</button>
      </div>
    </div>
    <div class="ocms-team__wrapper">
      <div class="ocms-team__blocks">${cardsHtml}
      </div>
    </div>
  </div>
</section>`;
}

function renderAboutHeader(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow  = String(d.eyebrow  ?? '');
  const heading  = String(d.heading  ?? '');
  const videoUrl = d.videoUrl ? String(d.videoUrl) : '';
  const imageSrc = d.imageUrl
    ? String(d.imageUrl)
    : (d.imageAssetId ? ctx.resolveAsset(String(d.imageAssetId)) : '');
  const imageAlt = String(d.imageAlt ?? '');

  const uid = Math.random().toString(36).slice(2, 8);
  const cls = `ocms-ah-${uid}`;
  const tl  = `--ah-tl-${uid}`;
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. Coexists safely alongside this section's own
  // custom per-instance line-mask + SVG-path-draw wiring below (targets
  // .ocms-about-header__heading/__path1/__path2 descendants, not
  // __container itself). .ocms-about-header (section root) is
  // deliberately overflow:visible (for the SVG bleed below the section),
  // so no ancestor redirects this class's animation-timeline:view() source.
  const animationClass = resolveAnimationClass(ctx.props);

  const inlineCSS = [
    `.${cls} { view-timeline: ${tl} block; }`,
    `.${cls} .ocms-about-header__heading .ocms-line-mask .ocms-line { animation-timeline: ${tl}; }`,
    `.${cls} .ocms-about-header__heading .ocms-line-mask:nth-child(1) .ocms-line { animation-range: entry 40% cover 30%; }`,
    `.${cls} .ocms-about-header__heading .ocms-line-mask:nth-child(2) .ocms-line { animation-range: entry 55% cover 45%; }`,
    `.${cls} .ocms-about-header__path1 { animation: ocms-ah-path1-draw linear both; animation-timeline: ${tl}; animation-range: entry 0% cover 80%; }`,
    `.${cls} .ocms-about-header__path2 { animation: ocms-ah-path2-draw linear both; animation-timeline: ${tl}; animation-range: entry 0% cover 80%; }`,
    `@supports not (animation-timeline: view()) { .${cls} .ocms-about-header__heading .ocms-line-mask .ocms-line { animation: none; transform: none; } .${cls} .ocms-about-header__path1, .${cls} .ocms-about-header__path2 { animation: none; stroke-dasharray: none; } }`,
  ].join('\n');

  let mediaHtml = '';
  if (videoUrl) {
    mediaHtml = `<video autoplay muted loop playsinline class="ocms-about-header__video"><source src="${escapeHtml(videoUrl)}" type="video/mp4"></video>`;
  } else if (imageSrc) {
    mediaHtml = `<img class="ocms-about-header__image" src="${escapeHtml(imageSrc)}" alt="${escapeHtml(imageAlt)}" loading="lazy">`;
  }

  return `<style>${inlineCSS}</style>
<section class="ocms-about-header ocms-feature ${cls}">
  <div class="ocms-about-header__container${animationClass}">
    ${eyebrow ? `<h2 class="ocms-feature-eyebrow ocms-about-header__eyebrow">${escapeHtml(eyebrow)}</h2>` : ''}
    <p class="ocms-about-header__heading">
      ${wrapInLineMasks(heading, 30)}
    </p>
    ${mediaHtml ? `<div class="ocms-about-header__asset">${mediaHtml}</div>` : ''}
  </div>
  <svg class="ocms-about-header__svg" viewBox="0 0 1239 1617" aria-hidden="true">
    <path class="ocms-about-header__path1" d="M973.5 -2L1238.5 131V997L-4 1618"/>
    <path class="ocms-about-header__path2" d="M-1.5 391L883 822.5L-2.5 1266"/>
  </svg>
</section>`;
}

function renderApproachHeader(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow    = String(d.eyebrow  ?? '');
  const heading    = String(d.heading  ?? '');
  const baseSrc    = d.baseImageUrl
    ? String(d.baseImageUrl)
    : (d.baseImageAssetId ? ctx.resolveAsset(String(d.baseImageAssetId)) : '');
  const overlaySrc = d.overlayImageUrl
    ? String(d.overlayImageUrl)
    : (d.overlayImageAssetId ? ctx.resolveAsset(String(d.overlayImageAssetId)) : '');
  const baseAlt    = String(d.baseAlt    ?? '');
  const overlayAlt = String(d.overlayAlt ?? baseAlt);

  const uid = Math.random().toString(36).slice(2, 8);
  const cls = `ocms-apph-${uid}`;
  const tl  = `--apph-tl-${uid}`;
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. Coexists safely alongside this section's own
  // custom per-instance line-mask + clip-path-reveal wiring below
  // (targets __heading/__overlay descendants, not __container itself).
  // .ocms-approach-header (section root) has no overflow declared, so no
  // ancestor redirects this class's animation-timeline:view() source.
  const animationClass = resolveAnimationClass(ctx.props);

  // The section is ~2229px tall. The sticky window = wrapper height (1800px)
  // minus assets height (828px) = 972px of scroll range while sticky.
  // Section cover range (for tall section > viewport): cover 0% when section
  // top = viewport top, cover 100% when section bottom = viewport bottom.
  // Overlay reveal: starts when section starts covering viewport; ends near
  // when sticky window is exhausted. cover 15%→85% centers the animation.
  const inlineCSS = [
    `.${cls} { view-timeline: ${tl} block; }`,
    `.${cls} .ocms-approach-header__heading .ocms-line-mask .ocms-line { animation-timeline: ${tl}; }`,
    `.${cls} .ocms-approach-header__heading .ocms-line-mask:nth-child(1) .ocms-line { animation-range: entry 50% cover 10%; }`,
    `.${cls} .ocms-approach-header__heading .ocms-line-mask:nth-child(2) .ocms-line { animation-range: entry 60% cover 15%; }`,
    `.${cls} .ocms-approach-header__overlay { animation: ocms-apph-reveal linear both; animation-timeline: ${tl}; animation-range: cover 15% cover 85%; }`,
    `@supports not (animation-timeline: view()) { .${cls} .ocms-approach-header__heading .ocms-line-mask .ocms-line { animation: none; transform: none; } .${cls} .ocms-approach-header__overlay { animation: none; clip-path: none; } }`,
  ].join('\n');

  return `<style>${inlineCSS}</style>
<section class="ocms-approach-header ocms-feature ${cls}">
  <div class="ocms-approach-header__container${animationClass}">
    ${eyebrow ? `<h2 class="ocms-feature-eyebrow ocms-approach-header__eyebrow">${escapeHtml(eyebrow)}</h2>` : ''}
    <p class="ocms-approach-header__heading">
      ${wrapInLineMasks(heading, 28)}
    </p>
    <div class="ocms-approach-header__wrapper">
      <div class="ocms-approach-header__assets">
        <div class="ocms-approach-header__mask">
          ${baseSrc ? `<img class="ocms-approach-header__base" src="${escapeHtml(baseSrc)}" alt="${escapeHtml(baseAlt)}" loading="lazy">` : ''}
          ${overlaySrc ? `<img class="ocms-approach-header__overlay" src="${escapeHtml(overlaySrc)}" alt="${escapeHtml(overlayAlt)}" loading="lazy">` : ''}
        </div>
      </div>
    </div>
  </div>
</section>`;
}

interface BeliefsItem { word: string; subtitle: string; }

function renderAboutBeliefs(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow = String(d.eyebrow ?? '');
  const items = (d.items ?? []) as BeliefsItem[];

  const uid = Math.random().toString(36).slice(2, 8);
  const cls = `ocms-ab-${uid}`;
  const tl  = `--ab-tl-${uid}`;
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. Applied to .ocms-about-beliefs__container,
  // which itself has its own overflow:hidden — that's the SAME element
  // this class targets, not an ancestor of it, so per spec (only
  // ancestors redirect a scroll timeline's source) it does not affect
  // this class's animation-timeline:view() sourcing from the document.
  // Coexists safely alongside the custom per-instance word-mask +
  // SVG-path-draw wiring below (targets __mask/__svg path descendants).
  const animationClass = resolveAnimationClass(ctx.props);

  // Stagger: each block's mask reveals at progressively later cover ranges.
  // All three complete by cover 50% so text is fully resolved at mid-section.
  // Block 1: cover 5%→25%, Block 2: cover 18%→38%, Block 3: cover 32%→50%.
  const inlineCSS = [
    `.${cls} { view-timeline: ${tl} block; }`,
    `.${cls} .ocms-about-beliefs__mask { animation-timeline: ${tl}; }`,
    `.${cls} .ocms-about-beliefs__block:nth-child(1) .ocms-about-beliefs__mask { animation-range: cover 5% cover 25%; }`,
    `.${cls} .ocms-about-beliefs__block:nth-child(2) .ocms-about-beliefs__mask { animation-range: cover 18% cover 38%; }`,
    `.${cls} .ocms-about-beliefs__block:nth-child(3) .ocms-about-beliefs__mask { animation-range: cover 32% cover 50%; }`,
    `.${cls} .ocms-about-beliefs__svg path { animation: ocms-ab-path-draw linear both; animation-timeline: ${tl}; animation-range: entry 0% cover 80%; }`,
    `@supports not (animation-timeline: view()) { .${cls} .ocms-about-beliefs__mask { animation: none; transform: none; } .${cls} .ocms-about-beliefs__svg path { animation: none; stroke-dasharray: none; } }`,
  ].join('\n');

  const blocksHtml = items.slice(0, 3).map((item, i) => `
    <div class="ocms-about-beliefs__block" style="--block-idx:${i}">
      <div class="ocms-about-beliefs__heading">
        <div class="ocms-about-beliefs__mask">${escapeHtml(item.word)}</div>
      </div>
      <div class="ocms-about-beliefs__title">${escapeHtml(item.subtitle)}</div>
    </div>`).join('');

  return `<style>${inlineCSS}</style>
<section class="ocms-about-beliefs ocms-feature ${cls}">
  ${eyebrow ? `<h2 class="ocms-feature-eyebrow ocms-about-beliefs__eyebrow">${escapeHtml(eyebrow)}</h2>` : ''}
  <div class="ocms-about-beliefs__container${animationClass}">${blocksHtml}
  </div>
  <div class="ocms-about-beliefs__background" aria-hidden="true">
    <svg class="ocms-about-beliefs__svg" viewBox="0 0 1600 1000" fill="none">
      <path d="M-1 421.5L212.5 532.5V751L-1 644.5M1600.5 0.5L1095.5 253V1139M1600.5 314L1376.5 425.5V1139"/>
    </svg>
  </div>
</section>`;
}

interface ProcessItem {
  number: string;
  title: string;
  description: string;
  imageUrl?: string;
  imageAssetId?: string;
  ctaText?: string;
  ctaUrl?: string;
}

// Scroll windows (percent of the section's view timeline) over which each
// panel fades in and out. A step's CTA is clickable only between its
// fade-in end and fade-out start, since the stacked panels overlap.
const PROCESS_PANEL_FADES: { fadeIn: [number, number]; fadeOut?: [number, number] }[] = [
  { fadeIn: [17, 23], fadeOut: [32, 38] },
  { fadeIn: [35, 42], fadeOut: [52, 58] },
  { fadeIn: [55, 62], fadeOut: [72, 78] },
  { fadeIn: [75, 82] },
];

function processPanelCss(cls: string, tl: string, i: number): string {
  const { fadeIn, fadeOut } = PROCESS_PANEL_FADES[i];
  const inRange = `cover ${fadeIn[0]}% cover ${fadeIn[1]}%`;
  if (!fadeOut) {
    return `.${cls} .ocms-process__panel--${i + 1} { animation: ocms-proc-fade-in linear both; animation-timeline: ${tl}; animation-range: ${inRange}; }`;
  }
  return `.${cls} .ocms-process__panel--${i + 1} { animation: ocms-proc-fade-in linear both, ocms-proc-fade-out linear forwards; animation-timeline: ${tl}, ${tl}; animation-range: ${inRange}, cover ${fadeOut[0]}% cover ${fadeOut[1]}%; }`;
}

function processCtaLiveRange(i: number): string {
  const { fadeIn, fadeOut } = PROCESS_PANEL_FADES[i];
  return `cover ${fadeIn[1]}% cover ${fadeOut ? fadeOut[0] : 100}%`;
}

function renderProcess(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const eyebrow   = String(d.eyebrow ?? '');
  const introData = (d.intro ?? {}) as { heading?: string; description?: string };
  const introHeading = String(introData.heading ?? '');
  const introDesc    = String(introData.description ?? '');
  const items = (d.items ?? []) as ProcessItem[];

  const uid = Math.random().toString(36).slice(2, 8);
  const cls = `ocms-proc-${uid}`;
  const tl  = `--proc-tl-${uid}`;
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. Applied to .ocms-process__sticky, which
  // itself has its own overflow:hidden — that's the SAME element this
  // class targets, not an ancestor of it, so per spec (only ancestors
  // redirect a scroll timeline's source) it does not affect this class's
  // animation-timeline:view() sourcing from the document. .ocms-process
  // (section root) has no overflow declared either. Coexists safely
  // alongside the per-instance panel crossfade wiring below (targets
  // __panel/__progress-bar descendants, a different property/element).
  const animationClass = resolveAnimationClass(ctx.props);

  // Panel crossfade: intro fades out, panels 1-3 fade in then out,
  // panel 4 fades in and stays. Two animations per middle panel:
  // fade-in with fill:both (hides before range) + fade-out with
  // fill:forwards only (no backwards fill, so fade-in wins before range).
  const hasCta = items.slice(0, 4).some(item => item.ctaText);
  const inlineCSS = [
    `.${cls} { view-timeline: ${tl} block; }`,
    `.${cls} .ocms-process__progress-bar { animation: ocms-proc-bar linear both; animation-timeline: ${tl}; animation-range: cover 8% cover 92%; }`,
    `.${cls} .ocms-process__panel--intro { animation: ocms-proc-fade-out linear both; animation-timeline: ${tl}; animation-range: cover 15% cover 20%; }`,
    ...PROCESS_PANEL_FADES.map((_, i) => processPanelCss(cls, tl, i)),
    ...(hasCta ? [
      `.${cls} .ocms-process__panel { pointer-events: none; }`,
      `.${cls} .ocms-process__cta a { pointer-events: none; visibility: hidden; }`,
      ...items.slice(0, 4).map((item, i) => item.ctaText
        ? `.${cls} .ocms-process__panel--${i + 1} .ocms-process__cta a { animation: ocms-proc-cta-live linear; animation-timeline: ${tl}; animation-range: ${processCtaLiveRange(i)}; }`
        : ''),
      `@media (max-width: 600px) { .${cls} .ocms-process__panel { pointer-events: auto !important; } .${cls} .ocms-process__cta a { pointer-events: auto !important; visibility: visible !important; animation: none !important; } }`,
    ] : []),
    `@supports not (animation-timeline: view()) { .${cls} .ocms-process__panel, .${cls} .ocms-process__cta a { pointer-events: auto; visibility: visible; } .${cls} { height: auto; } .${cls} .ocms-process__sticky { position: relative; } .${cls} .ocms-process__panel { position: relative; inset: unset; } .${cls} .ocms-process__panel--intro, .${cls} .ocms-process__panel--1, .${cls} .ocms-process__panel--2, .${cls} .ocms-process__panel--3, .${cls} .ocms-process__panel--4 { opacity: 1; animation: none; } .${cls} .ocms-process__progress-bar { transform: scaleX(1); animation: none; } }`,
  ].filter(Boolean).join('\n');

  const panelsHtml = items.slice(0, 4).map((item, i) => {
    const imgSrc = item.imageUrl
      ? String(item.imageUrl)
      : (item.imageAssetId ? ctx.resolveAsset(item.imageAssetId) : '');
    return `
    <div class="ocms-process__panel ocms-process__panel--${i + 1}">
      <div class="ocms-process__phase">
        <div class="ocms-process__phase-text">
          <h3 class="ocms-process__phase-number">${escapeHtml(item.number)}</h3>
          <p class="ocms-process__phase-title">${escapeHtml(item.title)}</p>
          <p class="ocms-process__phase-desc">${escapeHtml(item.description)}</p>
          ${item.ctaText ? `<div class="ocms-process__cta"><a href="${escapeHtml(sanitizeHref(String(item.ctaUrl ?? '')))}" class="ocms-feature-btn ocms-feature-btn--white">${escapeHtml(String(item.ctaText))}</a></div>` : ''}
        </div>
        <div class="ocms-process__phase-image">
          ${imgSrc ? `<img src="${escapeHtml(imgSrc)}" alt="" loading="lazy">` : ''}
        </div>
      </div>
    </div>`;
  }).join('');

  return `<style>${inlineCSS}</style>
<section class="ocms-process ocms-feature ${cls}">
  <div class="ocms-process__sticky${animationClass}">
    ${eyebrow ? `<h2 class="ocms-feature-eyebrow ocms-process__eyebrow">${escapeHtml(eyebrow)}</h2>` : ''}
    <div class="ocms-process__progress" aria-hidden="true">
      <div class="ocms-process__progress-bar"></div>
    </div>
    <div class="ocms-process__panel ocms-process__panel--intro">
      ${introHeading ? `<p class="ocms-process__intro-heading">${escapeHtml(introHeading)}</p>` : ''}
      ${introDesc ? `<p class="ocms-process__intro-text">${escapeHtml(introDesc)}</p>` : ''}
    </div>${panelsHtml}
  </div>
</section>`;
}

const SLIDE_DIRECTIONS = ['right', 'left', 'down', 'up', 'top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;
type SlideDirection = typeof SLIDE_DIRECTIONS[number];
const SLIDE_INIT: Record<SlideDirection, string> = {
  'right':         'translate(100%,   0)',
  'left':          'translate(-100%,  0)',
  'down':          'translate(0,    -100%)',
  'up':            'translate(0,     100%)',
  'top-left':      'translate(-100%, -100%)',
  'top-right':     'translate( 100%, -100%)',
  'bottom-left':   'translate(-100%,  100%)',
  'bottom-right':  'translate( 100%,  100%)',
};

function renderImageSlide(ctx: SectionContext): string {
  const d = (ctx.data ?? ctx.props) as Record<string, unknown>;
  const baseSrc     = String(d.baseImageUrl ?? '') || (d.baseImageAssetId ? ctx.resolveAsset(String(d.baseImageAssetId)) : '');
  const overSrc     = String(d.overImageUrl  ?? '') || (d.overImageAssetId  ? ctx.resolveAsset(String(d.overImageAssetId))  : '');
  const baseHeading = String(d.baseHeading ?? '');
  const overHeading = String(d.overHeading  ?? '');
  const dir: SlideDirection = SLIDE_DIRECTIONS.includes(String(d.direction) as SlideDirection)
    ? String(d.direction) as SlideDirection
    : 'right';
  const uid = Math.random().toString(36).slice(2, 8);
  const cls = `ocms-is-${uid}`;
  const tl  = `--is-tl-${uid}`;
  // Reads ctx.props directly, never `d` — `animation` is a LOOK property
  // (docs/CMS_VARIATIONS_DESIGN.md) that must never be overridable by a
  // dynamic ctx.data source. Applied to .ocms-image-slide__sticky, which
  // itself has its own overflow:hidden — that's the SAME element this
  // class targets, not an ancestor of it, so per spec (only ancestors
  // redirect a scroll timeline's source) it does not affect this class's
  // animation-timeline:view() sourcing from the document. .ocms-image-slide
  // (section root) has no overflow declared either. Coexists safely
  // alongside the per-instance slide/heading wiring below (targets
  // __over/__heading descendants, a different property/element).
  const animationClass = resolveAnimationClass(ctx.props);

  // 400vh section: sticky locks at cover 20%, image slide cover 30%→65%
  // Base heading slides in at lock (entry 100% ≈ cover 20%), completes by cover 33%.
  // Over heading slides in with the over image (cover 33%→50%): text arrives as image slides in.
  const inlineCSS = [
    `.${cls} { view-timeline: ${tl} block; }`,
    `.${cls} .ocms-image-slide__over { transform: ${SLIDE_INIT[dir]}; animation: ocms-is-slide-${dir} linear both; animation-timeline: ${tl}; animation-range: cover 30% cover 65%; }`,
    `.${cls} .ocms-image-slide__heading--base { animation: ocms-is-heading-slide linear both; animation-timeline: ${tl}; animation-range: entry 100% cover 33%; }`,
    `.${cls} .ocms-image-slide__heading--over { animation: ocms-is-heading-slide linear both; animation-timeline: ${tl}; animation-range: cover 33% cover 50%; }`,
    `@supports not (animation-timeline: view()) { .${cls} .ocms-image-slide__over { transform: none; animation: none; } .${cls} .ocms-image-slide__heading { opacity: 1; transform: none; animation: none; } }`,
  ].join('\n');

  return `<style>${inlineCSS}</style>
<section class="ocms-image-slide ocms-feature ${cls}">
  <div class="ocms-image-slide__sticky${animationClass}">
    <div class="ocms-image-slide__base">
      ${baseSrc ? `<img src="${escapeHtml(baseSrc)}" alt="" loading="lazy" />` : ''}
      ${baseHeading ? `<div class="ocms-image-slide__heading ocms-image-slide__heading--base"><h1>${escapeHtml(baseHeading)}</h1></div>` : ''}
    </div>
    <div class="ocms-image-slide__over">
      ${overSrc ? `<img src="${escapeHtml(overSrc)}" alt="" loading="lazy" />` : ''}
      ${overHeading ? `<div class="ocms-image-slide__heading ocms-image-slide__heading--over"><h1>${escapeHtml(overHeading)}</h1></div>` : ''}
    </div>
  </div>
</section>`;
}

// ===========================================
// REGISTRATION
// ===========================================

const contentMeta = { category: 'content' as const, expectedDataSource: 'static' as const };

registerSection({ id: 'text-cta', name: 'Text CTA', description: 'Large heading with line-by-line scroll reveal + eyebrow + CTA. Add heading2 to enable sticky two-panel crossfade.', ...contentMeta, requiredProps: ['heading'], optionalProps: ['eyebrow', 'ctaText', 'ctaUrl', 'heading2', 'eyebrow2', 'ctaText2', 'ctaUrl2', 'animation'] }, renderTextCta, buildFeatureCSS);
registerSection({ id: 'product-grid', name: 'Product Grid', description: 'Asymmetric image grid with parallax offsets + overlay titles', ...contentMeta, requiredProps: ['items'], optionalProps: ['eyebrow', 'description', 'ctaText', 'ctaUrl', 'animation'] }, renderProductGrid, buildFeatureCSS);
registerSection({ id: 'showroom-banner', name: 'Showroom Banner', description: '200vh dark section — sticky container, scale-up media, border draw, column spread', ...contentMeta, requiredProps: ['heading'], optionalProps: ['eyebrow', 'details', 'detailsLabel', 'ctaText', 'ctaUrl', 'imageUrl', 'imageAssetId', 'animation'] }, renderShowroom, buildFeatureCSS);
registerSection({ id: 'duo-images', name: 'Duo Images', description: 'Two images with opposing parallax scroll offsets', ...contentMeta, requiredProps: [], optionalProps: ['image1Url', 'image2Url', 'animation'] }, renderDuoImages, buildFeatureCSS);
registerSection({ id: 'featured-projects', name: 'Featured Projects', description: 'Heading + CTA with list of project rows — title, pill tags, arrow, hover image preview', ...contentMeta, requiredProps: ['heading', 'items'], optionalProps: ['eyebrow', 'ctaText', 'ctaUrl', 'animation'] }, renderFeaturedProjects, buildFeatureCSS);
registerSection({ id: 'client-story', name: 'Client Story', description: 'Large quote with line-by-line reveal + photo + attribution', category: 'social-proof' as const, expectedDataSource: 'static' as const, requiredProps: ['quote', 'name'], optionalProps: ['eyebrow', 'role', 'photoUrl', 'animation'] }, renderClientStory, buildFeatureCSS);
registerSection({ id: 'final-cta', name: 'Final CTA', description: 'Heading with line reveal + two CTA buttons (filled + outlined)', category: 'conversion' as const, expectedDataSource: 'static' as const, requiredProps: ['heading'], optionalProps: ['eyebrow', 'ctaText', 'ctaUrl', 'secondaryCtaText', 'secondaryCtaUrl', 'animation'] }, renderFinalCta, buildFeatureCSS);
registerSection({ id: 'text-header', name: 'Text Header', description: 'Page-level header: eyebrow + large heading with line-mask reveal. Centered or left-aligned.', ...contentMeta, requiredProps: ['heading'], optionalProps: ['eyebrow', 'layout', 'animation'] }, renderTextHeader, buildFeatureCSS);
registerSection({ id: 'text-block', name: 'Text Block', description: 'Editorial 2-column prose: numbered label + mid-size heading on left, rich content on right. Used for docs, policies, long-form pages.', ...contentMeta, requiredProps: ['content'], optionalProps: ['label', 'heading', 'animation'] }, renderTextBlock, buildFeatureCSS);
registerSection({ id: 'text-asset', name: 'Text + Asset', description: 'Narrow text column beside a tall portrait image. Layout: image-right (default) or image-left.', ...contentMeta, requiredProps: ['body'], optionalProps: ['eyebrow', 'imageUrl', 'imageAssetId', 'imageAlt', 'layout', 'animation'] }, renderTextAsset, buildFeatureCSS);
registerSection({ id: 'asset', name: 'Asset', description: 'Standalone centered image, max-width 790px. Visual separator between prose sections.', ...contentMeta, requiredProps: ['imageUrl'], optionalProps: ['imageAssetId', 'imageAlt', 'animation'] }, renderAsset, buildFeatureCSS);
registerSection({ id: 'text-blocks', name: 'Text Blocks', description: 'Eyebrow left, heading + list of title/body blocks right. Great for values, principles, features.', ...contentMeta, requiredProps: ['heading', 'items'], optionalProps: ['eyebrow', 'animation'] }, renderTextBlocks, buildFeatureCSS);
registerSection({ id: 'founders', name: 'Founders', description: 'Portrait cards with name + role, plus intro paragraph. For founders, leadership, key people.', category: 'social-proof' as const, expectedDataSource: 'static' as const, requiredProps: ['items'], optionalProps: ['eyebrow', 'intro', 'animation'] }, renderFounders, buildFeatureCSS);
registerSection({ id: 'contact-details', name: 'Contact Details', description: 'Labeled info rows — each row has a label + blocks on the right (phone, email, address, booking link).', category: 'conversion' as const, expectedDataSource: 'static' as const, requiredProps: ['rows'], optionalProps: ['animation'] }, renderContactDetails, buildFeatureCSS);
registerSection({ id: 'faq-feature', name: 'FAQ', description: 'Native <details> accordion with plus/minus indicators. No JavaScript required. Editorial style.', ...contentMeta, requiredProps: ['items'], optionalProps: ['eyebrow', 'heading', 'groups', 'showAskWidget', 'animation'], transitions: 'calm' as const }, renderFaqFeature, buildFeatureCSS);
registerSection({ id: 'image-header', name: 'Image Header', description: 'Page hero with full-bleed background image. Cream/white text with subtle dark gradient for legibility. Bg URL via sanitizeCssUrl. Optional breadcrumbs trail replaces the plain eyebrow when provided.', ...contentMeta, requiredProps: ['heading'], optionalProps: ['eyebrow', 'breadcrumbs', 'imageUrl', 'imageAssetId', 'animation'] }, renderImageHeader, buildFeatureCSS);
registerSection({ id: 'awards', name: 'Awards', description: 'Eyebrow + heading + grid of award/press logos. Grayscale on rest, full color on hover.', category: 'social-proof' as const, expectedDataSource: 'static' as const, requiredProps: ['items'], optionalProps: ['eyebrow', 'heading', 'animation'] }, renderAwards, buildFeatureCSS);
registerSection({ id: 'manifesto', name: 'Manifesto', description: 'Editorial statement — eyebrow + lead paragraph + large heading with line-mask reveal + optional CTA.', ...contentMeta, requiredProps: ['heading'], optionalProps: ['eyebrow', 'lead', 'ctaText', 'ctaUrl', 'animation'] }, renderManifesto, buildFeatureCSS);
registerSection({ id: 'image-slide', name: 'Image Slide', description: 'Sticky section: first image visible on entry, second slides over it. Optional H1 overlays on each image. direction: right|left|down|up|top-left|top-right|bottom-left|bottom-right.', category: 'visual' as const, expectedDataSource: 'static' as const, requiredProps: ['baseImageUrl', 'overImageUrl'], optionalProps: ['baseImageAssetId', 'overImageAssetId', 'direction', 'baseHeading', 'overHeading', 'animation'] }, renderImageSlide, buildFeatureCSS);
registerSection({ id: 'team', name: 'Team', description: 'Horizontal scroll-snap carousel of portrait/landscape photo cards with name + role. Arrow-nav present as static HTML.', category: 'social-proof' as const, expectedDataSource: 'static' as const, requiredProps: ['items'], optionalProps: ['eyebrow', 'heading', 'animation'] }, renderTeam, buildFeatureCSS);
registerSection({ id: 'about-header', name: 'About Header', description: 'Dark hero section: centered eyebrow + 57.6px two-line heading with view-timeline reveal + full-width video/image asset + SVG decoration that extends below the section.', category: 'visual' as const, expectedDataSource: 'static' as const, requiredProps: ['heading'], optionalProps: ['eyebrow', 'videoUrl', 'imageUrl', 'imageAssetId', 'imageAlt', 'animation'] }, renderAboutHeader, buildFeatureCSS);
registerSection({ id: 'about-beliefs', name: 'About Beliefs', description: 'Three large masked-word blocks (172.8px) staggered horizontally with cream pill subtitles, SVG line background, and scroll-driven reveal.', category: 'content' as const, expectedDataSource: 'static' as const, requiredProps: ['items'], optionalProps: ['eyebrow', 'animation'] }, renderAboutBeliefs, buildFeatureCSS);
registerSection({ id: 'approach-header', name: 'Approach Header', description: '2229px tall page-header: centered eyebrow + 57.6px heading + sticky 828px image container with base photo + overlay image revealed by clip-path scroll animation.', category: 'visual' as const, expectedDataSource: 'static' as const, requiredProps: ['heading', 'baseImageUrl'], optionalProps: ['eyebrow', 'baseImageAssetId', 'overlayImageUrl', 'overlayImageAssetId', 'baseAlt', 'overlayAlt', 'animation'] }, renderApproachHeader, buildFeatureCSS);
registerSection({ id: 'process', name: 'Process', description: 'Dark 500vh sticky section: intro panel + 4 phase panels crossfade via scroll-driven opacity. Progress bar fills left-to-right. Adapted from a horizontal scroll-driven layout.', category: 'content' as const, expectedDataSource: 'static' as const, requiredProps: ['intro', 'items'], optionalProps: ['eyebrow', 'animation'] }, renderProcess, buildFeatureCSS);
