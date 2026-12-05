// ===========================================
// ENTRANCE ANIMATION GENERATION — smoke test (Task #102)
// ===========================================
// Proves the generic entrance-animation pipeline actually works in a real
// browser, for all 3 pilot sections — not that a class name exists in a
// string, but that a real element genuinely starts hidden/offset before
// its scroll-timeline range, resolves to fully visible after it, and that
// prefers-reduced-motion genuinely overrides both of those into an
// immediately-visible final state. Mirrors line-reveal-generation.smoke.spec.ts's
// precedent of reading the REAL bundled CSS/HTML from @ordinatio/cms rather
// than a hand-authored fixture (BASE_CSS is not part of the package's
// public export surface — same deep-relative-import precedent that file
// already establishes for internal template modules).
//
// Run with:
//   pnpm exec playwright test entrance-animation-generation
// ===========================================

import { test, expect } from '@playwright/test';
// Deep relative imports, not `@ordinatio/cms` — matching
// line-reveal-generation.smoke.spec.ts's own established precedent:
// Playwright's test runner (unlike vitest) cannot resolve this workspace
// package's export map in this environment.
// Side-effect import: this is the SAME module the package's own
// src/index.ts imports (`import './templates/presets'`) to register every
// section — required before getSection() can find anything, since
// registration only happens when each section file is actually imported.
import '../src/templates/presets';
import { getSection, collectCSS } from '../src/templates/sections/types';
import { DEFAULT_THEME } from '../src/templates/theme';
import type { SectionContext } from '../src/templates/types';
import { buildBaseCSS } from '../src/templates/critical-css';
import { getActiveTheme } from '../src/themes/active';

const BASE_CSS = buildBaseCSS(getActiveTheme().palette);

const PILOT_SECTIONS: { id: string; props: Record<string, unknown> }[] = [
  { id: 'hero-split', props: { heading: 'Heading', animation: 'fade-up' } },
  { id: 'cta-centered', props: { heading: 'Heading', animation: 'slide-left' } },
  { id: 'faq-accordion', props: { heading: 'Heading', items: [{ question: 'Q', answer: 'A' }], animation: 'fade-in' } },
];

// Same 3 sections with animation explicitly off — the off state gets the
// same real-browser proof as every real value, not just a pure-function
// mapping check (resolve.test.ts already covers the mapping itself).
const PILOT_SECTIONS_NO_ANIMATION: { id: string; props: Record<string, unknown> }[] = [
  { id: 'hero-split', props: { heading: 'Heading', animation: 'none' } },
  { id: 'cta-centered', props: { heading: 'Heading', animation: 'none' } },
  { id: 'faq-accordion', props: { heading: 'Heading', items: [{ question: 'Q', answer: 'A' }], animation: 'none' } },
];

// faq-accordion applies the animation class to TWO elements
// (.ocms-faq__header and .ocms-faq__list — see faq.ts:renderFaq); both
// must be verified, not just the first one found, or a regression that
// broke only the second element would pass unnoticed.
const ANIMATED_SELECTORS: Record<string, string[]> = {
  'hero-split': ['.ocms-hero-split__text'],
  'cta-centered': ['.ocms-cta__inner'],
  'faq-accordion': ['.ocms-faq__header', '.ocms-faq__list'],
};

function renderSectionHtml(id: string, props: Record<string, unknown>): string {
  const section = getSection(id);
  if (!section) throw new Error(`Section "${id}" is not registered`);
  const ctx: SectionContext = {
    data: props,
    props,
    theme: DEFAULT_THEME,
    slotName: `entrance-animation-test-${id}`,
    resolveAsset: (assetId: string) => `/api/cms/assets/${assetId}`,
  };
  return section.render(ctx);
}

// A generous spacer keeps the animated element well outside the initial
// viewport (below the `animation-range: entry 0% entry 40%` window's start)
// without needing a real scroll event to fire first — Chromium computes
// scroll-driven animation progress from static layout position, not from a
// scroll callback, so the "before scrolling" assertion below is a genuine
// pre-reveal check, not a race against an event that hasn't happened yet.
// Includes the section's OWN registered CSS (via collectCSS — the same
// function the real static build uses to assemble page <style>), not just
// BASE_CSS — cta-centered's real `position: sticky` layout is real
// production CSS that a scroll-timeline animation could plausibly interact
// with, and a synthetic page missing it would not be a faithful test.
function buildPageHtml(sectionId: string, props: Record<string, unknown>): string {
  const html = renderSectionHtml(sectionId, props);
  return `<!doctype html><html><head><style>
    html,body { margin:0; padding:0; }
    ${BASE_CSS}
    ${collectCSS([sectionId])}
  </style></head><body>
    <div style="height:3000px"></div>
    ${html}
    <div style="height:3000px"></div>
  </body></html>`;
}

test.describe('entrance animation → real browser (Task #102)', () => {
  for (const { id, props } of PILOT_SECTIONS) {
    for (const selector of ANIMATED_SELECTORS[id]) {
      test(`${id} ${selector}: starts hidden/offset before its scroll-timeline range, fully visible after scrolling into view`, async ({ page }) => {
        await page.setContent(buildPageHtml(id, props), { waitUntil: 'load' });
        await page.waitForTimeout(100);

        const before = await page.locator(selector).evaluate((el) => ({
          opacity: getComputedStyle(el).opacity,
          animationName: getComputedStyle(el).animationName,
          animationTimeline: getComputedStyle(el).animationTimeline,
        }));
        expect(before.animationName, `${id} ${selector}: must have a real scroll-driven animation attached, not a static class with no effect`).not.toBe('none');
        expect(before.animationTimeline, `${id} ${selector}: must use a scroll-linked timeline`).toBe('view()');
        expect(
          Number(before.opacity),
          `${id} ${selector}: must genuinely start hidden (opacity 0) before entering the scroll-timeline range — a class existing without this would be a vacuous pass`,
        ).toBeLessThan(0.05);

        await page.locator(selector).scrollIntoViewIfNeeded();
        // Scroll-driven animation progress is computed synchronously from
        // layout on scroll, but give the compositor a frame to settle.
        await page.waitForTimeout(150);
        const after = await page.locator(selector).evaluate((el) => Number(getComputedStyle(el).opacity));
        expect(after, `${id} ${selector}: must reach fully visible (opacity 1) once scrolled well past its animation-range end`).toBeGreaterThan(0.95);
      });
    }
  }

  for (const { id, props } of PILOT_SECTIONS) {
    for (const selector of ANIMATED_SELECTORS[id]) {
      test(`${id} ${selector}: prefers-reduced-motion shows the final visible state immediately, without scrolling`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setContent(buildPageHtml(id, props), { waitUntil: 'load' });
        await page.waitForTimeout(100);

        const state = await page.locator(selector).evaluate((el) => ({
          opacity: getComputedStyle(el).opacity,
          transform: getComputedStyle(el).transform,
          animationName: getComputedStyle(el).animationName,
        }));
        expect(state.animationName, `${id} ${selector}: reduced motion must disable the animation entirely`).toBe('none');
        expect(
          Number(state.opacity),
          `${id} ${selector}: reduced motion must show the element fully visible immediately — a visitor with motion reduced enabled must never see it stuck invisible`,
        ).toBeCloseTo(1, 1);
        expect(state.transform, `${id} ${selector}: reduced motion must show the element in its final, untransformed position`).toBe('none');
      });
    }
  }

  for (const { id, props } of PILOT_SECTIONS_NO_ANIMATION) {
    for (const selector of ANIMATED_SELECTORS[id]) {
      test(`${id} ${selector}: animation 'none' renders normally visible with no attached animation, even before scrolling`, async ({ page }) => {
        await page.setContent(buildPageHtml(id, props), { waitUntil: 'load' });
        await page.waitForTimeout(100);

        const state = await page.locator(selector).evaluate((el) => ({
          opacity: getComputedStyle(el).opacity,
          animationName: getComputedStyle(el).animationName,
        }));
        expect(state.animationName, `${id} ${selector}: the 'none' marker class must attach no real animation`).toBe('none');
        expect(
          Number(state.opacity),
          `${id} ${selector}: with animation off, the element must render normally visible without needing to scroll first`,
        ).toBeGreaterThan(0.95);
      });
    }
  }
});

// ===========================================
// TASK #103 ROLLOUT — representative sample
// ===========================================
// Task #102 proved the generic pipeline itself against 3 structurally-simple
// pilots. Task #103 wired the SAME resolveAnimationClass call into all 58
// remaining registered sections — this is not new pipeline logic (already
// proven above), so a full re-proof of all 58 would be redundant with the
// pipeline-level proof; instead this samples sections from distinct code
// paths the rollout touched, to prove the WIRING generalized correctly
// across genuinely different structures, not just copy-pasted into one file.
// Every claim below was independently re-verified against the actual CSS
// before being written (an earlier draft of this sample had two factually
// wrong rationale comments — caught during this task's own review — for
// clip-reveal-hero and features-grid; both were replaced, not just
// re-worded, with sections that genuinely demonstrate the intended case):
//   - hero-fixed             (hero-variants.ts) — had a real
//     overflow:hidden→clip ancestor fix during the rollout
//     (.ocms-hero-fixed__sticky, an ancestor of .ocms-hero-fixed__content)
//   - text-cta               (feature-sections.ts) — animation coexists with a
//     pre-existing custom line-reveal choreography on sibling elements
//   - aperture-wipe-slider   (custom-sections.ts) — the animated element
//     (the <section> itself, .ocms-work-slider) genuinely HAS
//     `overflow: hidden` on ITSELF (verified: custom-sections.ts's own
//     `.ocms-work-slider { overflow: hidden }` rule) — a real self-overflow
//     case, confirming self ≠ ancestor for animation-timeline redirection.
//   - features-alternating  (features.ts) — regression test for a REAL bug
//     found during this task's own review and fixed in the same diff: the
//     animation class used to be stacked onto `.ocms-feature-alt__content`,
//     which already carries a hardcoded `ocms-scale-in` class — two
//     `animation`-shorthand classes on one element don't layer, so
//     slide-left/slide-right silently no-op'd, fade-up/fade-in silently
//     discarded scale-in, and 'none' didn't actually disable anything. Fixed
//     by moving the new class to the OUTER `.ocms-feature-alt` wrapper
//     instead — this test proves that fix for real, in a real browser.
//   - horizontal-process-track (custom-sections.ts) — the ONLY section in
//     the rollout using `class="${animationClass.trim()}"` (no other class
//     on that element, so the leading space resolveAnimationClass's class
//     string starts with is trimmed rather than left as a harmless-but-odd
//     leading space); also the animated element doubles as a NAMED
//     view-timeline source (`view-timeline-name: --hpt-...`) for its own
//     internal pan/exit choreography — proves the generic UNNAMED
//     `animation-timeline: view()` this field uses coexists cleanly with an
//     unrelated NAMED timeline on the same element.
//   - team-grid              (team.ts) — PER-ITEM animation target, no
//     overflow fix needed
//   - testimonials           (testimonials.ts) — PER-ITEM animation target,
//     coexists with pre-existing hardcoded slide classes on nested elements
const ROLLOUT_SECTIONS: { id: string; props: Record<string, unknown> }[] = [
  { id: 'hero-fixed', props: { heading: 'Heading', animation: 'fade-up' } },
  { id: 'text-cta', props: { heading: 'Heading', animation: 'slide-left' } },
  { id: 'aperture-wipe-slider', props: { items: [{ imageUrl: '/i.jpg', imageAlt: 'Alt', category: 'C', title: 'T' }], animation: 'fade-in' } },
  { id: 'features-alternating', props: { items: [{ title: 'T', description: 'D' }], animation: 'slide-right' } },
  { id: 'horizontal-process-track', props: { items: [{ eyebrow: 'E', heading: 'H', body: 'B' }], animation: 'fade-up' } },
  { id: 'team-grid', props: { items: [{ name: 'N', role: 'R' }], animation: 'fade-up' } },
  { id: 'testimonials', props: { items: [{ quote: 'Q', name: 'N' }], animation: 'slide-left' } },
];

const ROLLOUT_SECTIONS_NO_ANIMATION: { id: string; props: Record<string, unknown> }[] = ROLLOUT_SECTIONS.map(
  ({ id, props }) => ({ id, props: { ...props, animation: 'none' } }),
);

const ROLLOUT_ANIMATED_SELECTORS: Record<string, string[]> = {
  'hero-fixed': ['.ocms-hero-fixed__content'],
  'text-cta': ['.ocms-text-cta__inner'],
  'aperture-wipe-slider': ['.ocms-work-slider'],
  'features-alternating': ['.ocms-feature-alt'],
  // No stable class of its own — the animation class is its ONLY class
  // (hence the `.trim()` in the render function). Selected by its id suffix
  // instead, which is unique on this synthetic single-section page.
  'horizontal-process-track': ['[id$="-track"]'],
  'team-grid': ['.ocms-team-card'],
  'testimonials': ['.ocms-testimonial'],
};

test.describe('entrance animation → real browser (Task #103 rollout sample)', () => {
  for (const { id, props } of ROLLOUT_SECTIONS) {
    for (const selector of ROLLOUT_ANIMATED_SELECTORS[id]) {
      test(`${id} ${selector}: starts hidden/offset before its scroll-timeline range, fully visible after scrolling into view`, async ({ page }) => {
        await page.setContent(buildPageHtml(id, props), { waitUntil: 'load' });
        await page.waitForTimeout(100);

        const before = await page.locator(selector).evaluate((el) => ({
          opacity: getComputedStyle(el).opacity,
          animationName: getComputedStyle(el).animationName,
          animationTimeline: getComputedStyle(el).animationTimeline,
        }));
        expect(before.animationName, `${id} ${selector}: must have a real scroll-driven animation attached, not a static class with no effect`).not.toBe('none');
        expect(before.animationTimeline, `${id} ${selector}: must use a scroll-linked timeline`).toBe('view()');
        expect(
          Number(before.opacity),
          `${id} ${selector}: must genuinely start hidden (opacity 0) before entering the scroll-timeline range — a class existing without this would be a vacuous pass`,
        ).toBeLessThan(0.05);

        await page.locator(selector).scrollIntoViewIfNeeded();
        await page.waitForTimeout(150);
        const after = await page.locator(selector).evaluate((el) => Number(getComputedStyle(el).opacity));
        expect(after, `${id} ${selector}: must reach fully visible (opacity 1) once scrolled well past its animation-range end`).toBeGreaterThan(0.95);
      });
    }
  }

  for (const { id, props } of ROLLOUT_SECTIONS) {
    for (const selector of ROLLOUT_ANIMATED_SELECTORS[id]) {
      test(`${id} ${selector}: prefers-reduced-motion shows the final visible state immediately, without scrolling`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setContent(buildPageHtml(id, props), { waitUntil: 'load' });
        await page.waitForTimeout(100);

        const state = await page.locator(selector).evaluate((el) => ({
          opacity: getComputedStyle(el).opacity,
          transform: getComputedStyle(el).transform,
          animationName: getComputedStyle(el).animationName,
        }));
        expect(state.animationName, `${id} ${selector}: reduced motion must disable the animation entirely`).toBe('none');
        expect(
          Number(state.opacity),
          `${id} ${selector}: reduced motion must show the element fully visible immediately — a visitor with motion reduced enabled must never see it stuck invisible`,
        ).toBeCloseTo(1, 1);
        expect(state.transform, `${id} ${selector}: reduced motion must show the element in its final, untransformed position`).toBe('none');
      });
    }
  }

  for (const { id, props } of ROLLOUT_SECTIONS_NO_ANIMATION) {
    for (const selector of ROLLOUT_ANIMATED_SELECTORS[id]) {
      test(`${id} ${selector}: animation 'none' renders normally visible with no attached animation, even before scrolling`, async ({ page }) => {
        await page.setContent(buildPageHtml(id, props), { waitUntil: 'load' });
        await page.waitForTimeout(100);

        const state = await page.locator(selector).evaluate((el) => ({
          opacity: getComputedStyle(el).opacity,
          animationName: getComputedStyle(el).animationName,
        }));
        expect(state.animationName, `${id} ${selector}: the 'none' marker class must attach no real animation`).toBe('none');
        expect(
          Number(state.opacity),
          `${id} ${selector}: with animation off, the element must render normally visible without needing to scroll first`,
        ).toBeGreaterThan(0.95);
      });
    }
  }
});
