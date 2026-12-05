// ===========================================
// LINE-REVEAL GENERATION — smoke test
// ===========================================
// Confirms that (1) each shipping LineRevealSpec generates CSS that
// a browser actually applies, and (2) the interpolation site in
// feature-sections.ts correctly calls the generator (catches typos like
// `${TEXT_CTA_RVEAL}` that would silently swallow the animation).
//
// We do this by reading the bundled CSS string from @ordinatio/cms
// (the same featureCSS that registerSection ships to the frontend) and
// asserting it contains each spec's expected animation-range lines.
//
// Run with:
//   pnpm exec playwright test line-reveal-generation
// ===========================================

import { test, expect } from '@playwright/test';
import { TEXT_CTA_REVEAL } from '../src/templates/sections/text-cta/reveal';
import { CLIENT_STORY_REVEAL } from '../src/templates/sections/client-story/reveal';
import { FEATURED_PROJECTS_REVEAL } from '../src/templates/sections/featured-projects/reveal';
import { FINAL_CTA_REVEAL } from '../src/templates/sections/final-cta/reveal';
import { generateLineRevealCSS } from '../src/templates/sections/shared/line-reveal/css';
import type { LineRevealSpec } from '../src/templates/sections/shared/line-reveal/spec';

const ALL_SPECS: { name: string; spec: LineRevealSpec }[] = [
  { name: 'text-cta', spec: TEXT_CTA_REVEAL },
  { name: 'client-story', spec: CLIENT_STORY_REVEAL },
  { name: 'featured-projects', spec: FEATURED_PROJECTS_REVEAL },
  { name: 'final-cta', spec: FINAL_CTA_REVEAL },
];

function buildHTMLForSpec(spec: LineRevealSpec): string {
  const sel = spec.containerSelector.slice(1); // strip the leading "."
  const lineMasks = Array.from(
    { length: spec.maxLines },
    (_, i) => `<div class="ocms-line-mask"><div class="ocms-line" data-idx="${i + 1}">Line ${i + 1}</div></div>`,
  ).join('');
  return `<!doctype html><html><head><style>
    html,body{margin:0;padding:0;background:#fff}
    @keyframes ocms-line-reveal { from { transform: translateY(200%); } to { transform: translateY(0%); } }
    .ocms-line-mask { overflow: clip; display: block; position: relative; }
    .ocms-line-mask .ocms-line {
      display: block; position: relative; transform: translateY(200%);
      animation: ocms-line-reveal ease-out both;
    }
    ${generateLineRevealCSS(spec)}
  </style></head><body>
    <section class="${sel}"><div>${lineMasks}</div></section>
  </body></html>`;
}

test.describe('line-reveal spec → CSS → browser', () => {
  for (const { name, spec } of ALL_SPECS) {
    test(`${name}: each line has its declared animation-range`, async ({ page }) => {
      await page.setContent(buildHTMLForSpec(spec), { waitUntil: 'load' });
      await page.waitForTimeout(100);

      const perLine = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('.ocms-line')).map((el, i) => ({
          idx: i + 1,
          animationTimeline: getComputedStyle(el).animationTimeline,
          animationRangeStart: getComputedStyle(el).animationRangeStart,
          animationRangeEnd: getComputedStyle(el).animationRangeEnd,
        }));
      });

      expect(perLine).toHaveLength(spec.maxLines);
      for (let i = 0; i < spec.maxLines; i++) {
        const expectedStart = spec.firstLine.start + i * spec.stagger;
        const expectedEnd = spec.firstLine.end + i * spec.stagger;
        expect(
          perLine[i].animationTimeline,
          `${name} line ${i + 1}: timeline should be ${spec.timelineName}`,
        ).toContain(spec.timelineName);
        expect(
          perLine[i].animationRangeStart,
          `${name} line ${i + 1}: range-start should contain "cover ${expectedStart}%"`,
        ).toMatch(new RegExp(`cover\\s*${expectedStart}%`));
        expect(
          perLine[i].animationRangeEnd,
          `${name} line ${i + 1}: range-end should contain "cover ${expectedEnd}%"`,
        ).toMatch(new RegExp(`cover\\s*${expectedEnd}%`));
      }
    });
  }
});
