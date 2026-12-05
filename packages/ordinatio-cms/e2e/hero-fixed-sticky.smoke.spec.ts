// ===========================================
// HERO-FIXED STICKY BEHAVIOR — smoke test
// ===========================================
// Verifies the structural change from position:fixed to
// position:sticky. Invariants:
//
//   1. While scrolling through the hero's 200vh container, the
//      sticky child stays pinned at viewport top (y ≈ 0).
//   2. When the container exits the viewport, sticky releases — the
//      next section appears cleanly without the hero floating over it.
//   3. The effect works when the hero is nested in a container (which
//      the old position:fixed + sibling-selector approach could not).
//
// Run with:
//   pnpm exec playwright test hero-fixed-sticky
// ===========================================

import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SECTIONS_DIR = path.join(
  process.cwd(),
  'src', 'templates', 'sections',
);

// Pull just the hero-fixed slice of sharedHeroCSS for the isolated test
// page. We look for the "Hero Variant: Fixed/Pinned" comment block and
// extract from there through the mobile media query.
function extractHeroFixedCSS(): string {
  const src = fs.readFileSync(
    path.join(SECTIONS_DIR, 'hero-variants.ts'),
    'utf8',
  );
  const start = src.indexOf('/* === Hero Variant: Fixed/Pinned');
  const end = src.indexOf('/* === Hero Variant: Feature');
  if (start === -1 || end === -1) {
    throw new Error('Could not locate hero-fixed CSS block');
  }
  return src.slice(start, end);
}

function buildHTML({ nested }: { nested: boolean }): string {
  const heroCss = extractHeroFixedCSS();
  const hero = `
    <section class="ocms-hero-fixed">
      <div class="ocms-hero-fixed__sticky" style="--ocms-hero-bg: url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 1 1%22><rect width=%221%22 height=%221%22 fill=%22%23336%22/></svg>')">
        <div class="ocms-hero-fixed__overlay"></div>
        <div class="ocms-hero-fixed__content">
          <h1 class="ocms-hero-fixed__heading" data-testid="fixed-heading">Pinned heading</h1>
        </div>
      </div>
    </section>
    <section data-testid="next-section" style="height: 100vh; background: #0f0; display: flex; align-items: center; justify-content: center;">
      <h2>Next Section</h2>
    </section>
  `;
  const body = nested
    ? `<div data-testid="nesting-parent" style="padding: 40px; background: #eee;">${hero}</div>`
    : hero;
  return `<!doctype html><html><head><meta charset="utf-8"/>
    <style>
      :root { --color-primary: #222; }
      html,body{margin:0;padding:0}
      * { box-sizing: border-box; }
      ${heroCss}
    </style></head><body>${body}</body></html>`;
}

async function stickyTopAt(page: import('@playwright/test').Page): Promise<number> {
  return await page.evaluate(() => {
    const el = document.querySelector('.ocms-hero-fixed__sticky')!;
    return Math.round(el.getBoundingClientRect().top);
  });
}

async function headingVisible(page: import('@playwright/test').Page): Promise<boolean> {
  return await page.evaluate(() => {
    const el = document.querySelector('[data-testid="fixed-heading"]')!;
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= window.innerHeight && r.height > 0;
  });
}

test.describe('hero-fixed: sticky pinning behavior', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  for (const nested of [false, true]) {
    test(`stays pinned while container is in view (${nested ? 'nested' : 'top-level'})`, async ({ page }) => {
      await page.setContent(buildHTML({ nested }), { waitUntil: 'load' });
      await page.waitForTimeout(100);

      // Scroll 0: sticky child at top=0
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(50);
      expect(await stickyTopAt(page)).toBeLessThanOrEqual(nested ? 50 : 5);

      // Scroll 500px into the 200vh container: sticky stays pinned (top ≈ 0)
      await page.evaluate(() => window.scrollTo(0, 500));
      await page.waitForTimeout(50);
      const pinnedTop = await stickyTopAt(page);
      expect(Math.abs(pinnedTop)).toBeLessThanOrEqual(nested ? 50 : 5);
      expect(await headingVisible(page)).toBe(true);

      // Scroll further — still within the sticky pin window.
      // Container is 200vh (1800px); sticky is 100vh (900px). Pin
      // window = 1800 - 900 = 900px. Test at 800 (safely within).
      await page.evaluate(() => window.scrollTo(0, 800));
      await page.waitForTimeout(50);
      expect(Math.abs(await stickyTopAt(page))).toBeLessThanOrEqual(nested ? 50 : 5);
    });

    test(`releases when container exits viewport (${nested ? 'nested' : 'top-level'})`, async ({ page }) => {
      await page.setContent(buildHTML({ nested }), { waitUntil: 'load' });
      await page.waitForTimeout(100);

      // Scroll way past the hero container (container is 200vh = 1800px).
      // Everything above y=1900 is "past the hero".
      await page.evaluate(() => window.scrollTo(0, 2100));
      await page.waitForTimeout(50);

      // The sticky element's top should now be negative (scrolled past).
      const stickyTop = await stickyTopAt(page);
      expect(stickyTop).toBeLessThan(0);

      // And the "next section" should be on-screen.
      const nextVisible = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="next-section"]')!;
        const r = el.getBoundingClientRect();
        return r.top < window.innerHeight && r.bottom > 0;
      });
      expect(nextVisible).toBe(true);
    });
  }

  test('no stray position:fixed left in the hero CSS (regression guard)', async () => {
    const css = extractHeroFixedCSS();
    // The old leak: `.ocms-hero-fixed { position: fixed; ... }`.
    expect(css).not.toMatch(/\.ocms-hero-fixed\s*\{[^}]*position:\s*fixed/);
    // The old spacer approach — check for it as a class/selector, not
    // as a word in the rationale comment.
    expect(css).not.toMatch(/\.ocms-hero-fixed__spacer\b/);
  });
});
