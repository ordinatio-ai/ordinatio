// ===========================================
// CMS TEMPLATES — CRITICAL CSS
// ===========================================
// Collects CSS from only the sections used on
// a page, prepends base reset/utilities, and
// returns a single string for inlining in <head>.
//
// STALE BUDGET, KEPT FOR BACKWARD COMPAT ONLY (Task #70): the 15KB
// CSS_BUDGET_BYTES below and the `overBudget` field it feeds were set in
// this engine's single-section MVP era and were never recalibrated as
// visually-rich reference design sections were added — real shipped templates
// exceed it by 16-22x. `overBudget` has NO real caller today (every
// production call site destructures only `{ css, bytes }`, per
// `perf-budget.ts`'s own header) — it is exercised solely by a pin test
// (`templates.test.ts`). THE REAL, CURRENT, PER-TEMPLATE BUDGET SYSTEM IS
// `./perf-budget.ts` (`TEMPLATE_BUDGETS`, `classifyBudget`,
// `measureAllTemplates`) — consult that file, not this constant, for any
// question about whether a page's CSS is within budget.
// ===========================================

import { collectCSS, themedCss } from './sections/types';
import { getActiveTheme } from '../themes/active';

const CSS_BUDGET_BYTES = 15_360; // 15KB — STALE, see file header. Real budgets: ./perf-budget.ts

// ----- Base Reset & Utilities (~2KB) -----

export const buildBaseCSS = themedCss(({ brand }) => `/* === Base Reset === */
/* Design Principles (from Harvey.ai):
   1. One spacing scale: 64px (lg), 128px (xl), 160px (2xl)
   2. Asymmetric section padding — intentional, not balanced
   3. Only 5 font sizes: 14, 16, 20, 32, 48, 72
   4. Weight 400-500, never bold — size + color create hierarchy
   5. Negative letter-spacing on large text (-0.01em)
   6. Line-height compresses as text grows: 1.5 → 1.3 → 1.1 → 1.05
   7. Wide container (1440px+) with 32px side padding
   8. Only 3 text colors: dark, medium, faint */
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
html { font-size: 16px; scroll-behavior: smooth; -webkit-text-size-adjust: 100%; }
body {
  font-family: var(--font-body, system-ui, sans-serif);
  color: var(--color-text, #1a1a2e);
  background: var(--color-bg, #fff);
  line-height: 1.5; letter-spacing: normal;
  font-size: 16px; font-weight: 400;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
img, picture, video, canvas, svg { display: block; max-width: 100%; height: auto; }
input, button, textarea, select { font: inherit; }
a { color: var(--color-accent); text-decoration: none; }
a:hover { text-decoration: underline; }
h1, h2, h3, h4, h5, h6 {
  font-family: var(--font-heading, system-ui, sans-serif);
  color: var(--color-text);
}
/* Harvey type scale: 72 / 48 / 32 / 20 / 16 / 14 */
h1 { font-size: 72px; font-weight: 400; line-height: 1.05; letter-spacing: -0.0125em; }
h2 { font-size: 32px; font-weight: 500; line-height: 1.1; letter-spacing: -0.01em; }
h3 { font-size: 20px; font-weight: 500; line-height: 1.3; letter-spacing: normal; }
h4 { font-size: 20px; font-weight: 400; line-height: 1.3; }
h5 { font-size: 16px; font-weight: 500; line-height: 1.5; }
h6 { font-size: 14px; font-weight: 500; line-height: 1.3; letter-spacing: -0.01em; }

/* Nav-specific color override (desktop — over hero) */
.ocms-nav .ocms-nav__logo,
.ocms-nav .ocms-nav__link { color: #fff !important; }
/* Panel links use dark text on white background */
.ocms-nav__panel .ocms-nav__link { color: var(--color-text) !important; }

/* Hero-specific overrides (must win over global heading color) */
.ocms-hero-full h1,
.ocms-hero-full p,
.ocms-hero-full .ocms-hero-full__heading,
.ocms-hero-full .ocms-hero-full__subheading { color: #fff !important; }
.ocms-hero-video h1,
.ocms-hero-video p { color: #fff !important; }
p { font-size: 16px; line-height: 1.5; margin-bottom: 0; }
small { font-size: 14px; line-height: 1.3; }

/* === Spacing Scale (Harvey system) === */
/* lg: 64px  |  xl: 128px  |  2xl: 160px */

/* === Layout Utilities === */
.ocms-container {
  width: 83.33%; /* 10/12 columns — matches Harvey's grid inset */
  max-width: 1200px;
  margin: 0 auto;
  padding: 0;
}
.ocms-section {
  min-height: 100vh; min-height: 100dvh;
  display: flex; flex-direction: column; justify-content: center;
  padding: 160px 0; /* 2xl top and bottom */
  position: relative;
}
.ocms-section--surface { background: var(--color-surface, #faf9f7); }
/* Fallback updated 2026-09-23 to match theme.ts's real default
   (${brand}, the theme brand colour) — this class has no
   live caller anywhere in this codebase today (checked via grep across
   every section's own render function), but a stale fallback here
   would silently reintroduce the old wrong navy the moment a future
   section starts using it. */
.ocms-section--dark { background: var(--color-primary, ${brand}); color: #fff; }
.ocms-section--dark h1, .ocms-section--dark h2,
.ocms-section--dark h3, .ocms-section--dark h4 { color: #fff; }
.ocms-section--dark p { color: rgba(255,255,255,0.85); }
.ocms-grid { display: grid; gap: 32px; }
.ocms-grid--2 { grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr)); }
.ocms-grid--3 { grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); }
.ocms-grid--4 { grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr)); }
@media (max-width: 768px) {
  .ocms-container { padding: 0 20px; }
  .ocms-grid--3, .ocms-grid--4 { grid-template-columns: 1fr; }
  .ocms-section { padding: 80px 0; }
  h1 { font-size: 40px; }
}
.ocms-text-center { text-align: center; }
.ocms-text-balance { text-wrap: balance; }

/* === Button === */
.ocms-btn {
  display: inline-flex; align-items: center; justify-content: center;
  padding: 1.1rem 2.75rem; border-radius: 0;
  font-weight: 500; font-size: 0.75rem; letter-spacing: 0.2em;
  text-transform: uppercase; cursor: pointer; border: none;
  transition: all 0.3s ease;
  text-decoration: none; line-height: 1;
}
.ocms-btn:hover { text-decoration: none; }
.ocms-btn:active { transform: scale(0.98); }
.ocms-btn--primary {
  background: var(--color-primary); color: #fff;
  border: 1.5px solid var(--color-primary);
}
.ocms-btn--primary:hover {
  background: transparent; color: var(--color-primary);
}
.ocms-btn--secondary {
  background: transparent; color: var(--color-text);
  border: 1.5px solid var(--color-text);
}
.ocms-btn--secondary:hover {
  background: var(--color-text); color: var(--color-bg);
}
.ocms-btn--white {
  background: transparent; color: #fff;
  border: 1.5px solid #fff;
}
.ocms-btn--white:hover {
  background: #fff; color: var(--color-primary);
}
/* Secondary companion to --white: same white text but a subtler
   border so it sits visually below a --white primary on the same
   dark background. Replaces the inline-style hack previously used
   in hero-dark-gradient and hero-fullscreen. */
.ocms-btn--white-subtle {
  background: transparent; color: #fff;
  border: 1.5px solid rgba(255,255,255,0.3);
}
.ocms-btn--white-subtle:hover {
  background: rgba(255,255,255,0.1); border-color: #fff;
}

/* === Parallax Container === */
.ocms-parallax { perspective: 1px; overflow-x: hidden; overflow-y: auto; }
.ocms-parallax__layer { transform: translateZ(-1px) scale(2); position: absolute; inset: 0; z-index: -1; }

/* === Scroll-Driven Section Transitions (icomat-inspired) === */

/* Section wipe: next section slides up over the previous one */
.ocms-section--wipe {
  position: sticky; top: 0; z-index: 1;
}
.ocms-section--wipe + .ocms-section--wipe { z-index: 2; }
.ocms-section--wipe + .ocms-section--wipe + .ocms-section--wipe { z-index: 3; }
.ocms-section--wipe + .ocms-section--wipe + .ocms-section--wipe + .ocms-section--wipe { z-index: 4; }

/* Slide-in from left */
@keyframes ocms-slide-left {
  from { opacity: 0; transform: translateX(-60px); }
  to { opacity: 1; transform: translateX(0); }
}
.ocms-slide-left {
  animation: ocms-slide-left ease-out both;
  animation-timeline: view();
  animation-range: entry 0% entry 40%;
}

/* Slide-in from right */
@keyframes ocms-slide-right {
  from { opacity: 0; transform: translateX(60px); }
  to { opacity: 1; transform: translateX(0); }
}
.ocms-slide-right {
  animation: ocms-slide-right ease-out both;
  animation-timeline: view();
  animation-range: entry 0% entry 40%;
}

/* Scale up on enter */
@keyframes ocms-scale-in {
  from { opacity: 0; transform: scale(0.9); }
  to { opacity: 1; transform: scale(1); }
}
.ocms-scale-in {
  animation: ocms-scale-in ease-out both;
  animation-timeline: view();
  animation-range: entry 0% entry 50%;
}

/* Fade up from below (Task #102 — generic per-variation entrance animation,
   distinct from the theme-wide .ocms-reveal mechanism below: this is an
   opt-in per-section-variation "look" property, see
   shared/entrance-animation/resolve.ts) */
@keyframes ocms-fade-up {
  from { opacity: 0; transform: translateY(32px); }
  to { opacity: 1; transform: translateY(0); }
}
.ocms-fade-up {
  animation: ocms-fade-up ease-out both;
  animation-timeline: view();
  animation-range: entry 0% entry 40%;
}

/* Fade in, no motion — for content where a slide/rise reads as gimmicky */
@keyframes ocms-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
.ocms-fade-in {
  animation: ocms-fade-in ease-out both;
  animation-timeline: view();
  animation-range: entry 0% entry 40%;
}

/* Fallback: everything visible without animation */
@supports not (animation-timeline: view()) {
  .ocms-slide-left, .ocms-slide-right, .ocms-scale-in,
  .ocms-fade-up, .ocms-fade-in {
    animation: none; opacity: 1; transform: none;
  }
}

/* Respect the OS-level reduced-motion preference — NONE of the five
   scroll-driven entrance animations above checked for this before Task
   #102 (confirmed via the 2026-08-08 scoping investigation: none of the
   three pre-existing custom per-section animation files did either).
   Placed after every animation declaration above so equal-specificity
   source order lets it win; sets the SAME end-state the real animation
   would reach, not just "no animation" — an element must never be stuck
   invisible for a visitor who has motion reduced enabled. */
@media (prefers-reduced-motion: reduce) {
  .ocms-slide-left, .ocms-slide-right, .ocms-scale-in,
  .ocms-fade-up, .ocms-fade-in {
    animation: none; opacity: 1; transform: none;
  }
}

/* Legacy reveal class: always visible; no script toggles it. */
.ocms-reveal { opacity: 1; transform: none; }

/* === Frosted === */
.ocms-frosted {
  background: rgba(255, 255, 255, var(--frosted-opacity, 0.15));
  backdrop-filter: blur(var(--frosted-blur, 20px));
  -webkit-backdrop-filter: blur(var(--frosted-blur, 20px));
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: var(--radius, 8px);
}

/* === Prose (article content) === */
.ocms-prose { max-width: 65ch; margin: 0 auto; }
.ocms-prose p { margin-bottom: 1.5em; }
.ocms-prose h2 { margin-top: 2em; margin-bottom: 0.75em; }
.ocms-prose h3 { margin-top: 1.5em; margin-bottom: 0.5em; }
.ocms-prose ul, .ocms-prose ol { margin-bottom: 1.5em; padding-left: 1.5em; }
.ocms-prose li { margin-bottom: 0.5em; }
.ocms-prose blockquote {
  border-left: 4px solid var(--color-accent, #e94560);
  padding: 1em 1.5em; margin: 1.5em 0;
  background: var(--color-surface, #f8f9fa);
  border-radius: 0 var(--radius, 8px) var(--radius, 8px) 0;
}
.ocms-prose img { border-radius: var(--radius, 8px); margin: 2em 0; }
.ocms-prose code { background: var(--color-surface, #f8f9fa); padding: 0.2em 0.4em; border-radius: 4px; font-size: 0.9em; }
`);

// ----- Critical CSS Assembly -----

/**
 * Collect critical CSS for a page: base + only the sections used.
 * Returns the CSS string and its byte size.
 */
export function buildCriticalCSS(
  sectionIds: string[],
  themeVars: string,
  typeScale: string,
  fontImport: string,
): { css: string; bytes: number; overBudget: boolean } {
  const sectionCSS = collectCSS(sectionIds);

  const parts = [
    fontImport,
    '',
    `:root {\n  ${themeVars}\n  ${typeScale}\n}`,
    '',
    buildBaseCSS(getActiveTheme().palette),
    '',
    sectionCSS,
  ];

  const css = parts.join('\n');
  const bytes = new TextEncoder().encode(css).length;

  return {
    css,
    bytes,
    overBudget: bytes > CSS_BUDGET_BYTES,
  };
}
