// ===========================================
// SHOWROOM-BANNER — invariants + generator contract
// ===========================================

import { describe, it, expect } from 'vitest';
import type { ShowroomChoreography } from './choreography';
import { SHOWROOM_CHOREOGRAPHY } from './choreography';
import { generateShowroomCSS } from './css';

const RANGE_RE = /\b(entry|exit|cover|contain)\b/;

function assertValid(spec: ShowroomChoreography): void {
  expect(spec.timelineName).toMatch(/^--/);
  expect(spec.containerSelector).toMatch(/^\./);
  expect(spec.columnSlidePx).toBeGreaterThan(0);
  expect(spec.media.startScale).toBeGreaterThan(0);
  expect(spec.media.endScale).toBeGreaterThan(spec.media.startScale);
  expect(spec.media.startOpacity).toBeGreaterThanOrEqual(0);
  expect(spec.media.startOpacity).toBeLessThanOrEqual(1);
  expect(spec.media.endOpacity).toBeGreaterThanOrEqual(0);
  expect(spec.media.endOpacity).toBeLessThanOrEqual(1);
  expect(spec.primaryRange).toMatch(RANGE_RE);
  expect(spec.headingRange).toMatch(RANGE_RE);
}

describe('ShowroomChoreography invariants', () => {
  it('the shipped spec is structurally valid', () => {
    assertValid(SHOWROOM_CHOREOGRAPHY);
  });

  it('rejects inverted media scale', () => {
    const bad: ShowroomChoreography = {
      ...SHOWROOM_CHOREOGRAPHY,
      media: { ...SHOWROOM_CHOREOGRAPHY.media, startScale: 1.0, endScale: 0.5 },
    };
    expect(() => assertValid(bad)).toThrow();
  });

  it('rejects negative column slide', () => {
    const bad: ShowroomChoreography = { ...SHOWROOM_CHOREOGRAPHY, columnSlidePx: -10 };
    expect(() => assertValid(bad)).toThrow();
  });

  it('rejects opacity > 1', () => {
    const bad: ShowroomChoreography = {
      ...SHOWROOM_CHOREOGRAPHY,
      media: { ...SHOWROOM_CHOREOGRAPHY.media, startOpacity: 1.4 },
    };
    expect(() => assertValid(bad)).toThrow();
  });
});

describe('generateShowroomCSS', () => {
  const css = generateShowroomCSS(SHOWROOM_CHOREOGRAPHY);

  it('declares the view-timeline on the section root', () => {
    expect(css).toContain(
      `${SHOWROOM_CHOREOGRAPHY.containerSelector} { view-timeline: ${SHOWROOM_CHOREOGRAPHY.timelineName} block; }`,
    );
  });

  it('column slide keyframes use the spec amplitude', () => {
    expect(css).toContain(`translateX(${SHOWROOM_CHOREOGRAPHY.columnSlidePx}px)`);
    expect(css).toContain(`translateX(-${SHOWROOM_CHOREOGRAPHY.columnSlidePx}px)`);
  });

  it('media keyframes use spec scale + opacity endpoints', () => {
    const m = SHOWROOM_CHOREOGRAPHY.media;
    expect(css).toContain(`scale(${m.startScale}); opacity: ${m.startOpacity};`);
    expect(css).toContain(`scale(${m.endScale});   opacity: ${m.endOpacity};`);
  });

  it('primary range is applied to border, cols, and media', () => {
    const r = SHOWROOM_CHOREOGRAPHY.primaryRange;
    const matches = css.match(new RegExp(`animation-range:\\s*${r}`.replace(/%/g, '%'), 'g'));
    // border, col-left, col-right, media = 4 uses of primaryRange
    expect(matches?.length ?? 0).toBe(4);
  });

  it('heading range is applied to line-masks', () => {
    expect(css).toContain(`animation-range: ${SHOWROOM_CHOREOGRAPHY.headingRange}`);
  });

  it('includes @supports fallback for browsers without animation-timeline', () => {
    expect(css).toContain('@supports not (animation-timeline: view())');
    // Fallback: media ends at the finished state (endScale + endOpacity)
    expect(css).toContain(`transform: scale(${SHOWROOM_CHOREOGRAPHY.media.endScale})`);
    expect(css).toContain(`opacity: ${SHOWROOM_CHOREOGRAPHY.media.endOpacity}`);
  });

  it('amplitude change propagates through all affected keyframes', () => {
    const wider = { ...SHOWROOM_CHOREOGRAPHY, columnSlidePx: 100 };
    const widerCss = generateShowroomCSS(wider);
    expect(widerCss).toContain('translateX(100px)');
    expect(widerCss).toContain('translateX(-100px)');
    expect(widerCss).not.toContain(`translateX(${SHOWROOM_CHOREOGRAPHY.columnSlidePx}px)`);
  });
});
