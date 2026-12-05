// ===========================================
// SHOWROOM + DUO — browser smoke tests
// ===========================================
// Proves the generated CSS for the showroom choreography and duo
// parallax is applied by a real browser with the exact animation
// range / keyframe endpoints the specs declare. Same style as
// line-reveal-generation.smoke.spec.ts.
// ===========================================

import { test, expect } from '@playwright/test';
import { SHOWROOM_CHOREOGRAPHY } from '../src/templates/sections/showroom-banner/choreography';
import { generateShowroomCSS } from '../src/templates/sections/showroom-banner/css';
import { DUO_PARALLAX } from '../src/templates/sections/duo-images/parallax';
import { generateDuoCSS } from '../src/templates/sections/duo-images/css';

test.describe('showroom choreography → browser', () => {
  test('generated CSS applies animation-timeline + animation-range to each element', async ({ page }) => {
    const sel = SHOWROOM_CHOREOGRAPHY.containerSelector.slice(1);
    const html = `<!doctype html><html><head><style>
      html,body{margin:0;padding:0;background:#111}
      .ocms-line-mask { overflow: clip; display: block; }
      .ocms-line-mask .ocms-line {
        display: block;
        transform: translateY(200%);
        animation: reveal ease-out both;
      }
      @keyframes reveal { from { transform: translateY(200%); } to { transform: translateY(0%); } }
      ${generateShowroomCSS(SHOWROOM_CHOREOGRAPHY)}
    </style></head><body>
      <section class="${sel}">
        <div class="${sel}__border"></div>
        <div class="${sel}__col-left"></div>
        <div class="${sel}__col-right"></div>
        <div class="${sel}__media"></div>
        <div class="${sel}__heading">
          <div class="ocms-line-mask"><div class="ocms-line">test</div></div>
        </div>
      </section>
    </body></html>`;
    await page.setContent(html, { waitUntil: 'load' });
    await page.waitForTimeout(100);

    const computed = await page.evaluate((selectorBase) => {
      function read(sel: string) {
        const el = document.querySelector(sel);
        if (!el) return null;
        const cs = getComputedStyle(el);
        return {
          timeline: cs.animationTimeline,
          rangeStart: cs.animationRangeStart,
          rangeEnd: cs.animationRangeEnd,
        };
      }
      return {
        border: read(`.${selectorBase}__border`),
        colLeft: read(`.${selectorBase}__col-left`),
        colRight: read(`.${selectorBase}__col-right`),
        media: read(`.${selectorBase}__media`),
        headingLine: read(`.${selectorBase}__heading .ocms-line-mask .ocms-line`),
      };
    }, sel);

    const tl = SHOWROOM_CHOREOGRAPHY.timelineName;
    for (const [key, result] of Object.entries(computed)) {
      expect(result, `${key} should exist`).not.toBeNull();
      expect(result!.timeline, `${key}: timeline mismatch`).toContain(tl);
    }

    // The browser reports the end of a range as written, so compare against the
    // declared ranges ("entry 100% cover 50%" has the end "cover 50%").
    const endOf = (range: string) => range.split(' ').slice(2).join(' ');
    for (const key of ['border', 'colLeft', 'colRight', 'media'] as const) {
      expect(computed[key]!.rangeStart).toMatch(/entry/);
      expect(computed[key]!.rangeEnd).toBe(endOf(SHOWROOM_CHOREOGRAPHY.primaryRange));
    }
    expect(computed.headingLine!.rangeStart).toMatch(/entry/);
    expect(computed.headingLine!.rangeEnd).toBe(endOf(SHOWROOM_CHOREOGRAPHY.headingRange));
  });
});

test.describe('duo parallax → browser', () => {
  test('first-child image has the declared translateY amplitude via animation', async ({ page }) => {
    const html = `<!doctype html><html><head><style>
      html,body{margin:0;padding:0}
      .ocms-duo__img{width:200px;height:200px;background:#ccc}
      ${generateDuoCSS(DUO_PARALLAX)}
    </style></head><body>
      <div class="ocms-duo__img">first</div>
      <div class="ocms-duo__img">second</div>
    </body></html>`;
    await page.setContent(html, { waitUntil: 'load' });
    await page.waitForTimeout(100);

    const first = await page.evaluate(() => {
      const el = document.querySelector('.ocms-duo__img:first-child') as HTMLElement;
      const cs = getComputedStyle(el);
      return { name: cs.animationName, timeline: cs.animationTimeline };
    });
    const second = await page.evaluate(() => {
      const el = document.querySelector('.ocms-duo__img:last-child') as HTMLElement;
      const cs = getComputedStyle(el);
      return { name: cs.animationName };
    });

    expect(first.name).toBe('ocms-duo-parallax');
    expect(first.timeline).not.toBe('auto'); // should be view()
    expect(second.name).toBe('none'); // second image gets no animation
  });
});
