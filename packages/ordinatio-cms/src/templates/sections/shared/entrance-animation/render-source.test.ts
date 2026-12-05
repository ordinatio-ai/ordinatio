// ===========================================
// ENTRANCE ANIMATION — render-source pin (Task #102 correction)
// ===========================================
// hero.ts/cta.ts/faq.ts each read `resolveAnimationClass(ctx.props)` — never
// `d` (= ctx.data ?? ctx.props) — because a dynamic word-field data source
// (ctx.data) must never be able to override a look field. The entrance-
// animation-generation.smoke.spec.ts e2e suite always builds ctx with
// `data: props, props: props` (the identical reference), so it can never
// distinguish the two; a regression that swapped `ctx.props` for `d` in any
// of the three renderers would pass every existing test. This file pins that
// specific invariant directly, with ctx.data and ctx.props deliberately
// carrying DIFFERENT animation values.
// ===========================================

import { describe, it, expect } from 'vitest';
import { getSection, DEFAULT_THEME } from '../../../../index';
import type { SectionContext } from '../../../types';

// expectedOccurrences: faq-accordion applies the animation class to TWO
// elements (.ocms-faq__header and .ocms-faq__list — see faq.ts:renderFaq),
// hero-split/cta-centered to exactly one — an exact count catches a stray
// duplicate or a missing element that a loose containment check would miss.
const PILOTS: Array<{ id: string; requiredProps: Record<string, unknown>; expectedOccurrences: number }> = [
  { id: 'hero-split', requiredProps: { heading: 'Test Heading' }, expectedOccurrences: 1 },
  { id: 'cta-centered', requiredProps: { heading: 'Test Heading' }, expectedOccurrences: 1 },
  { id: 'faq-accordion', requiredProps: {}, expectedOccurrences: 2 },
];

function ctxWithMismatchedAnimation(requiredProps: Record<string, unknown>, propsValue: string, dataValue: string): SectionContext {
  const props = { ...requiredProps, animation: propsValue };
  const data = { ...requiredProps, animation: dataValue };
  return {
    data,
    props,
    theme: DEFAULT_THEME,
    slotName: 'render-source-pin',
    resolveAsset: (id: string) => `/api/cms/assets/${id}`,
  };
}

describe('entrance animation — reads ctx.props, never ctx.data', () => {
  for (const { id, requiredProps, expectedOccurrences } of PILOTS) {
    // Run BOTH directions — not just props='fade-up'/data='slide-left' — so a
    // renderer that ignored ctx.props entirely and hardcoded a constant class
    // (e.g. always emitting 'fade-up') could not accidentally pass a
    // single-direction check.
    it(`${id} renders the animation class from ctx.props ('fade-up'), not ctx.data ('slide-left'), on exactly ${expectedOccurrences} element(s)`, () => {
      const section = getSection(id);
      if (!section) throw new Error(`${id} not registered`);
      const html = section.render(ctxWithMismatchedAnimation(requiredProps, 'fade-up', 'slide-left'));
      expect(html).not.toContain('ocms-slide-left');
      expect(html.match(/ocms-fade-up/g)?.length).toBe(expectedOccurrences);
    });

    it(`${id} renders the animation class from ctx.props ('slide-left') when reversed, not ctx.data ('fade-up')`, () => {
      const section = getSection(id);
      if (!section) throw new Error(`${id} not registered`);
      const html = section.render(ctxWithMismatchedAnimation(requiredProps, 'slide-left', 'fade-up'));
      expect(html).not.toContain('ocms-fade-up');
      expect(html.match(/ocms-slide-left/g)?.length).toBe(expectedOccurrences);
    });
  }
});
