// ===========================================
// CLIENT STORY — quote line-wrap render test
// ===========================================
// Closes a real gap self-caught via mutation testing: a unit test on
// wrapInLineMasks() alone (wrap-in-line-masks.test.ts) proves the
// FUNCTION behaves correctly when given Number.POSITIVE_INFINITY, but
// says nothing about whether renderClientStory (the REAL registered
// renderer) actually passes that value at its own call site — a
// regression that reverted the call site back to a finite
// maxCharsPerLine would pass every wrapInLineMasks-level test while
// silently reintroducing the exact live bug this fix closes
// (2026-09-20, disclosed directly: "looks like we have manual line
// breaks when th[e] line should wrap based upon the vw"). This file
// renders the REAL registered 'client-story' section through the
// section registry (getSection), the same technique
// photo-split-reveal.test.ts uses for its own render-level proofs.
// ===========================================

import { describe, it, expect } from 'vitest';
import { getSection, DEFAULT_THEME } from '../../index';
import type { SectionContext } from '../types';

function ctxFor(props: Record<string, unknown>): SectionContext {
  return {
    data: props,
    props,
    theme: DEFAULT_THEME,
    slotName: 'client-story',
    resolveAsset: (id: string) => `/api/cms/assets/${id}`,
  };
}

function render(props: Record<string, unknown>): string {
  const section = getSection('client-story');
  if (!section) throw new Error('client-story not registered');
  return section.render(ctxFor(props));
}

describe('client-story — quote line-wrap', () => {
  it('a real, long, no-manual-breaks testimonial quote renders as exactly ONE line-mask — real CSS wrapping applies inside it instead of a guessed character-count split', () => {
    const html = render({
      quote: 'Going custom at Example Studio meant that I got exactly what I wanted from the start. No compromises, no alterations after the fact. Just a perfect chair.',
      name: 'Blair H.',
      role: 'Springfield',
    });
    const quoteSection = html.slice(html.indexOf('ocms-client-story__quote'));
    const lineMaskCount = (quoteSection.match(/class="ocms-line-mask"/g) ?? []).length;
    expect(lineMaskCount).toBe(1);
  });

  it('the single line-mask contains the full, unmodified quote text (not truncated or re-split anywhere in the render path)', () => {
    const quote = 'The cut and style of my new chair are even better than I imagined going into this process.';
    const html = render({ quote, name: 'Scott R.' });
    expect(html).toContain(quote);
  });

  it('a quote with an explicit manual line break still gets one line-mask PER segment — the deliberate-break path is untouched by this fix', () => {
    const html = render({ quote: 'First deliberate line.\nSecond deliberate line.', name: 'Chad C.' });
    const quoteSection = html.slice(html.indexOf('ocms-client-story__quote'));
    const lineMaskCount = (quoteSection.match(/class="ocms-line-mask"/g) ?? []).length;
    expect(lineMaskCount).toBe(2);
  });
});
