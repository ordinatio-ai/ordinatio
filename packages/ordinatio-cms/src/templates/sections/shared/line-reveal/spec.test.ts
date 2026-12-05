// ===========================================
// LINE-REVEAL — invariant tests
// ===========================================
// Per-spec invariants enforce that every LineRevealSpec is
// structurally valid. Cross-spec invariants enforce that the four
// shipping specs don't collide (e.g. duplicate timeline names would
// cause every line-mask in both sections to animate on the wrong
// schedule).
// ===========================================

import { describe, it, expect } from 'vitest';
import type { LineRevealSpec } from './spec';
import { generateLineRevealCSS, collectTimelineNames } from './css';
import { TEXT_CTA_REVEAL } from '../../text-cta/reveal';
import { CLIENT_STORY_REVEAL } from '../../client-story/reveal';
import { FEATURED_PROJECTS_REVEAL } from '../../featured-projects/reveal';
import { FINAL_CTA_REVEAL } from '../../final-cta/reveal';

const ALL_REVEALS: LineRevealSpec[] = [
  TEXT_CTA_REVEAL,
  CLIENT_STORY_REVEAL,
  FEATURED_PROJECTS_REVEAL,
  FINAL_CTA_REVEAL,
];

function assertValid(spec: LineRevealSpec, label: string): void {
  expect(spec.timelineName, `${label}: timelineName must start with --`).toMatch(/^--/);
  expect(spec.containerSelector, `${label}: containerSelector must start with .`).toMatch(/^\./);
  expect(spec.maxLines, `${label}: maxLines must be >= 1`).toBeGreaterThanOrEqual(1);
  expect(spec.firstLine.start, `${label}: start < end`).toBeLessThan(spec.firstLine.end);
  expect(spec.stagger, `${label}: stagger must be > 0`).toBeGreaterThan(0);

  const lastLineEnd = spec.firstLine.end + (spec.maxLines - 1) * spec.stagger;
  expect(lastLineEnd, `${label}: last line's end (${lastLineEnd}%) must be <= 100`).toBeLessThanOrEqual(100);

  const firstLineStart = spec.firstLine.start;
  expect(firstLineStart, `${label}: first line's start must be >= 0`).toBeGreaterThanOrEqual(0);
}

describe('LineRevealSpec invariants — per spec', () => {
  for (const spec of ALL_REVEALS) {
    it(`${spec.containerSelector} is structurally valid`, () => {
      assertValid(spec, spec.containerSelector);
    });
  }
});

describe('LineRevealSpec invariants — cross spec', () => {
  it('timeline names are unique across all shipping specs', () => {
    const names = collectTimelineNames(ALL_REVEALS);
    const unique = new Set(names);
    if (unique.size !== names.length) {
      const dupes = names.filter((n, i) => names.indexOf(n) !== i);
      throw new Error(`Duplicate timeline names: ${dupes.join(', ')}`);
    }
    expect(unique.size).toBe(names.length);
  });

  it('container selectors are unique across all shipping specs', () => {
    const selectors = ALL_REVEALS.map((s) => s.containerSelector);
    expect(new Set(selectors).size).toBe(selectors.length);
  });
});

describe('generateLineRevealCSS', () => {
  it('produces one nth-child rule per maxLines', () => {
    const css = generateLineRevealCSS(TEXT_CTA_REVEAL);
    for (let i = 1; i <= TEXT_CTA_REVEAL.maxLines; i++) {
      expect(css).toContain(`nth-child(${i})`);
    }
    expect(css).not.toContain(`nth-child(${TEXT_CTA_REVEAL.maxLines + 1})`);
  });

  it('first line uses firstLine.start/end', () => {
    const css = generateLineRevealCSS(TEXT_CTA_REVEAL);
    expect(css).toContain(
      `nth-child(1) .ocms-line { animation-range: cover ${TEXT_CTA_REVEAL.firstLine.start}% cover ${TEXT_CTA_REVEAL.firstLine.end}%; }`,
    );
  });

  it('Nth line advances by (N-1) * stagger', () => {
    const spec = CLIENT_STORY_REVEAL;
    const css = generateLineRevealCSS(spec);
    for (let i = 0; i < spec.maxLines; i++) {
      const start = spec.firstLine.start + i * spec.stagger;
      const end = spec.firstLine.end + i * spec.stagger;
      expect(css).toContain(`nth-child(${i + 1}) .ocms-line { animation-range: cover ${start}% cover ${end}%; }`);
    }
  });

  it('declares view-timeline on the container', () => {
    const css = generateLineRevealCSS(TEXT_CTA_REVEAL);
    expect(css).toContain(`${TEXT_CTA_REVEAL.containerSelector} { view-timeline: ${TEXT_CTA_REVEAL.timelineName} block; }`);
  });

  it('wires animation-timeline to the container timeline', () => {
    const css = generateLineRevealCSS(TEXT_CTA_REVEAL);
    expect(css).toContain(
      `${TEXT_CTA_REVEAL.containerSelector} .ocms-line-mask .ocms-line { animation-timeline: ${TEXT_CTA_REVEAL.timelineName}; }`,
    );
  });
});

describe('generateLineRevealCSS — adversarial', () => {
  it('the assertValid function catches a stagger of 0', () => {
    const bad: LineRevealSpec = { ...TEXT_CTA_REVEAL, stagger: 0 };
    expect(() => assertValid(bad, 'bad')).toThrow();
  });

  it('the assertValid function catches last-line-end > 100', () => {
    const bad: LineRevealSpec = {
      ...TEXT_CTA_REVEAL,
      maxLines: 20, // 63 + 19*5 = 158 > 100
    };
    expect(() => assertValid(bad, 'bad')).toThrow();
  });

  it('the assertValid function catches non-monotonic firstLine', () => {
    const bad: LineRevealSpec = { ...TEXT_CTA_REVEAL, firstLine: { start: 70, end: 50 } };
    expect(() => assertValid(bad, 'bad')).toThrow();
  });
});
