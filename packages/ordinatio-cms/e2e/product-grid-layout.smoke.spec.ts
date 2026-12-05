// ===========================================
// PRODUCT-GRID LAYOUT — measurement smoke test
// ===========================================
// Catches layout-drift: verifies that the browser's actual card
// positions match the neutralTop/Bottom values declared in
// @ordinatio/cms product-grid/layout.ts. The unit test in
// product-grid/layout.test.ts proves the SPEC is internally
// consistent; this test proves the SPEC matches REALITY.
//
// If this fails after you changed column/marginTop values, update
// the neutralTop/Bottom fields in layout.ts to match the new reality,
// then re-run. The unit test will re-validate constraints under the
// new positions.
//
// Overlap between cards is checked by layout.test.ts, against its list of
// overlaps that were approved on purpose; a browser sweep cannot tell those
// from mistakes.
//
// Run with:
//   pnpm exec playwright test product-grid-layout
// ===========================================

import { test, expect } from '@playwright/test';
import { MEASUREMENT_VIEWPORT_WIDTH, PRODUCT_GRID_LAYOUT } from '../src/templates/sections/product-grid/layout';
import { generateLayoutCSS } from '../src/templates/sections/product-grid/css';

const CARD_BASE_CSS = `
.ocms-product-grid { margin: 135px 0; }
.ocms-product-grid__inner { margin: 0 36px; padding-top: 18px; position: relative; }
.ocms-product-grid__grid {
  display: grid;
  grid-template-columns: repeat(24, 1fr);
  column-gap: 18px;
  padding-top: 72px;
}
.ocms-product-grid__item {
  position: relative; overflow: hidden;
  display: flex; align-items: center; justify-content: center;
  aspect-ratio: 500 / 617;
}
`;

function buildHTML(): string {
  const layoutCSS = generateLayoutCSS(PRODUCT_GRID_LAYOUT);
  const cards = PRODUCT_GRID_LAYOUT.cards
    .map((_, i) => `<a href="#" class="ocms-product-grid__item" data-idx="${i + 1}"></a>`)
    .join('');
  return `<!doctype html><html><head><style>
    html,body{margin:0;padding:0;background:rgb(243,240,236)}*{box-sizing:border-box}
    ${CARD_BASE_CSS}
    ${layoutCSS}
  </style></head><body>
    <section class="ocms-product-grid"><div class="ocms-product-grid__inner">
      <div class="ocms-product-grid__grid">${cards}</div>
    </div></section>
    <div style="height:50vh"></div>
  </body></html>`;
}

test.describe('product-grid layout — browser reality check', () => {
  // The declared positions are real pixels measured at this width.
  test.use({ viewport: { width: MEASUREMENT_VIEWPORT_WIDTH, height: 900 } });

  test('declared neutralTop/Bottom match browser-measured positions (±2px tolerance)', async ({ page }) => {
    // Disable the parallax animations before measuring so we get each card's
    // rest position (neutral), not its current transform-during-scroll state.
    const disableAnim = `<style>.ocms-product-grid__item { animation: none !important; transform: none !important; }</style>`;
    await page.setContent(buildHTML().replace('</head>', `${disableAnim}</head>`), { waitUntil: 'load' });
    await page.waitForTimeout(300);

    const measured = await page.evaluate(() => {
      const grid = document.querySelector('.ocms-product-grid__grid')!;
      const gridTop = grid.getBoundingClientRect().top + window.scrollY;
      return Array.from(document.querySelectorAll('.ocms-product-grid__item')).map((el, i) => {
        const r = el.getBoundingClientRect();
        return {
          idx: i + 1,
          top: Math.round(r.top + window.scrollY - gridTop),
          bottom: Math.round(r.top + r.height + window.scrollY - gridTop),
        };
      });
    });

    const mismatches: string[] = [];
    PRODUCT_GRID_LAYOUT.cards.forEach((card, i) => {
      const m = measured[i];
      if (Math.abs(m.top - card.neutralTop) > 2) {
        mismatches.push(`Card${i + 1} top: declared ${card.neutralTop}, measured ${m.top}`);
      }
      if (Math.abs(m.bottom - card.neutralBottom) > 2) {
        mismatches.push(`Card${i + 1} bottom: declared ${card.neutralBottom}, measured ${m.bottom}`);
      }
    });

    if (mismatches.length > 0) {
      throw new Error(
        `Layout drift — update neutralTop/Bottom in layout.ts:\n${mismatches.join('\n')}`,
      );
    }
  });
});
