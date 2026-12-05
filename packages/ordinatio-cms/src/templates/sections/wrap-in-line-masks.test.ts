// ===========================================
// wrapInLineMasks — line-mask splitting contract
// ===========================================
// See feature-sections.ts's own header comment on wrapInLineMasks for
// the full story: its character-count "estimate" branch is a guess
// at where the browser will wrap, with no real layout knowledge, and
// real prose (client-story's testimonial quotes) exposed a live bug
// where the guessed wrap points visibly disagreed with the browser's
// real, viewport-driven wrapping (2026-09-20, disclosed directly:
// "looks like we have manual line breaks when th[e] line should wrap
// based upon the vw"). Fixed at that one call site by passing
// Number.POSITIVE_INFINITY — this file proves that input genuinely
// collapses to a single, un-split reveal unit (letting real CSS
// wrapping take over), and that the pre-existing explicit-'\n' and
// default-estimate behaviors other callers (headings) depend on are
// untouched.
// ===========================================

import { describe, it, expect } from 'vitest';
import { wrapInLineMasks } from './feature-sections';

function countLineMasks(html: string): number {
  return (html.match(/class="ocms-line-mask"/g) ?? []).length;
}

describe('wrapInLineMasks', () => {
  it('Number.POSITIVE_INFINITY produces exactly ONE line-mask, regardless of text length — the real fix for the "guessed wrap point" bug', () => {
    const longQuote =
      'Going custom at Example Studio meant that I got exactly what I wanted from the start. No compromises, no alterations after the fact. Just a perfect chair.';
    const html = wrapInLineMasks(longQuote, Number.POSITIVE_INFINITY);
    expect(countLineMasks(html)).toBe(1);
  });

  it('with Number.POSITIVE_INFINITY, the single line-mask contains the FULL original text verbatim (real CSS wrapping needs the whole string in one element, not pre-cut fragments)', () => {
    const quote = 'A full sentence that would previously have been cut at an arbitrary character count.';
    const html = wrapInLineMasks(quote, Number.POSITIVE_INFINITY);
    const lineMatch = html.match(/<span class="ocms-line">([^<]*)<\/span>/);
    expect(lineMatch).not.toBeNull();
    expect(lineMatch![1]).toBe(quote);
  });

  it('ADVERSARIAL: a genuinely long, multi-sentence quote — still exactly one line-mask, not silently re-split somewhere in the algorithm', () => {
    const veryLong = Array.from({ length: 40 }, (_, i) => `Sentence number ${i + 1} of a very long testimonial.`).join(' ');
    const html = wrapInLineMasks(veryLong, Number.POSITIVE_INFINITY);
    expect(countLineMasks(html)).toBe(1);
  });

  it('regression: explicit \\n breaks are UNCHANGED — each segment still gets its own line-mask (the branch every real heading call site relies on)', () => {
    const heading = 'Designed in Springfield.\nMade to fit you alone.\nFrom the world\'s finest cloth.';
    const html = wrapInLineMasks(heading);
    expect(countLineMasks(html)).toBe(3);
  });

  it('regression: the default character-count estimate still splits long, no-newline text into multiple lines (unaffected by the Infinity fix at the client-story call site)', () => {
    const longHeading = 'This is a heading that is long enough to genuinely exceed the default forty five character per line estimate';
    const html = wrapInLineMasks(longHeading);
    expect(countLineMasks(html)).toBeGreaterThan(1);
  });

  it('a short text (shorter than maxCharsPerLine) still produces exactly one line-mask under the default estimate — Infinity is not the only way to get one line, just the only way to GUARANTEE it for arbitrarily long text', () => {
    const html = wrapInLineMasks('Short.', 45);
    expect(countLineMasks(html)).toBe(1);
  });
});
