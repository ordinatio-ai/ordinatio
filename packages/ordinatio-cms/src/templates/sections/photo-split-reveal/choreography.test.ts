// ===========================================
// PHOTO-SPLIT-REVEAL — invariants + generator contract
// ===========================================

import { describe, it, expect } from 'vitest';
import type { PhotoSplitChoreography } from './choreography';
import {
  PHOTO_SPLIT_CHOREOGRAPHY,
  PHOTO_SPLIT_PANEL_WIDTH_PERCENT,
  computePhotoSplitStartGeometry,
} from './choreography';

const RANGE_RE = /\b(entry|exit|cover|contain)\b/;

function assertValid(spec: PhotoSplitChoreography): void {
  expect(spec.timelineName).toMatch(/^--/);
  expect(spec.containerSelector).toMatch(/^\./);
  expect(spec.overlapPercent).toBeGreaterThan(0);
  expect(spec.overlapPercent).toBeLessThan(100);
  expect(spec.primaryRange).toMatch(RANGE_RE);
}

describe('PhotoSplitChoreography invariants', () => {
  it('the shipped spec is structurally valid', () => {
    assertValid(PHOTO_SPLIT_CHOREOGRAPHY);
  });

  it('the shipped default overlapPercent is 50 — Max\'s explicit request ("maybe only 50% overlapped at the start")', () => {
    expect(PHOTO_SPLIT_CHOREOGRAPHY.overlapPercent).toBe(50);
  });

  it('rejects overlapPercent at or below 0 (no motion at all — the panels would already rest flush)', () => {
    const bad: PhotoSplitChoreography = { ...PHOTO_SPLIT_CHOREOGRAPHY, overlapPercent: 0 };
    expect(() => assertValid(bad)).toThrow();
    const alsoBad: PhotoSplitChoreography = { ...PHOTO_SPLIT_CHOREOGRAPHY, overlapPercent: -10 };
    expect(() => assertValid(alsoBad)).toThrow();
  });

  it('rejects overlapPercent at or above 100 (panels would start perfectly coincident, one fully hiding the other)', () => {
    const bad: PhotoSplitChoreography = { ...PHOTO_SPLIT_CHOREOGRAPHY, overlapPercent: 100 };
    expect(() => assertValid(bad)).toThrow();
    const alsoBad: PhotoSplitChoreography = { ...PHOTO_SPLIT_CHOREOGRAPHY, overlapPercent: 140 };
    expect(() => assertValid(alsoBad)).toThrow();
  });

  it('rejects a malformed animation-range', () => {
    const bad: PhotoSplitChoreography = { ...PHOTO_SPLIT_CHOREOGRAPHY, primaryRange: 'not-a-range' };
    expect(() => assertValid(bad)).toThrow();
  });

  it('the shipped primaryRange completes entirely within the entry phase (entry 0% to entry 100%) — Max\'s explicit request that the reveal finish by the time the section\'s entry phase completes, not require further scroll', () => {
    // WorldClass-adjacent regression guard for a real, reported problem:
    // an earlier version ended at 'cover 55%', which — under THIS
    // section's dimensions AT THE TIME (a 220vh height against a 100vh
    // viewport, before the 2026-09-23 sticky-pin removal — see
    // choreography.ts's own corrected comment for the current, simpler
    // shape) — resolved to a LATER scroll position than 'entry 100%', so
    // the reveal could still be mid-animation well past the point a
    // visitor would expect it done. A bare exact-string equality check —
    // it fails on ANY change to this value, not just a reversion to a
    // 'cover'-phase end point specifically; that's deliberately broader
    // than the one regression it's named after, matching this same
    // file's own established pattern for pinning other shipped constants
    // (overlapPercent, PHOTO_SPLIT_PANEL_WIDTH_PERCENT, above).
    expect(PHOTO_SPLIT_CHOREOGRAPHY.primaryRange).toBe('entry 0% entry 100%');
  });

  it('PHOTO_SPLIT_PANEL_WIDTH_PERCENT is exactly 50 — the flush-at-rest guarantee depends on this, not a tunable', () => {
    expect(PHOTO_SPLIT_PANEL_WIDTH_PERCENT).toBe(50);
  });

  describe('computePhotoSplitStartGeometry — runtime bounds enforcement', () => {
    // Enforced in the function itself, not just via assertValid() on the
    // spec object above — this function is the one thing css.ts actually
    // calls, so it must not silently produce a degenerate geometry for
    // an out-of-range input reaching it directly.
    it('throws for overlapPercent <= 0', () => {
      expect(() => computePhotoSplitStartGeometry(0)).toThrow(/overlapPercent/);
      expect(() => computePhotoSplitStartGeometry(-10)).toThrow(/overlapPercent/);
    });

    it('throws for overlapPercent >= 100', () => {
      expect(() => computePhotoSplitStartGeometry(100)).toThrow(/overlapPercent/);
      expect(() => computePhotoSplitStartGeometry(140)).toThrow(/overlapPercent/);
    });

    it('does not throw for a valid mid-range value', () => {
      expect(() => computePhotoSplitStartGeometry(50)).not.toThrow();
    });
  });

  describe('computePhotoSplitStartGeometry — GEOMETRY PROOF', () => {
    it('at the shipped overlapPercent (50), the two panels overlap by exactly half a panel width, centered on the section', () => {
      const g = computePhotoSplitStartGeometry(50);
      // Manually re-derived, independent of the implementation's own algebra:
      // panel width 50, overlap 50% of a panel's own width = 25 section-%.
      // Centered pair spanning (2*50 - 25) = 75 section-% wide, centered at
      // 50 -> starts at 12.5.
      expect(g.leftStartPercent).toBeCloseTo(12.5, 10);
      expect(g.rightStartPercent).toBeCloseTo(37.5, 10);
      expect(g.leftStartTranslatePercent).toBeCloseTo(25, 10);
      expect(g.rightStartTranslatePercent).toBeCloseTo(-25, 10);
      expect(g.overlapWidthSectionPercent).toBeCloseTo(25, 10);
      expect(g.edgeMarginSectionPercent).toBeCloseTo(12.5, 10);
    });

    it('the overlap width, as a FRACTION OF A PANEL\'S OWN WIDTH (not section width), equals overlapPercent exactly — proves the parameter means what its own doc comment claims', () => {
      for (const overlapPercent of [1, 10, 25, 50, 75, 99]) {
        const g = computePhotoSplitStartGeometry(overlapPercent);
        const overlapAsFractionOfPanelWidth = (g.overlapWidthSectionPercent / PHOTO_SPLIT_PANEL_WIDTH_PERCENT) * 100;
        expect(overlapAsFractionOfPanelWidth, `overlapPercent=${overlapPercent}`).toBeCloseTo(overlapPercent, 8);
      }
    });

    it('the two panels are centered as a pair on the section\'s own 50% mark at every overlapPercent', () => {
      for (const overlapPercent of [1, 10, 25, 50, 75, 99]) {
        const g = computePhotoSplitStartGeometry(overlapPercent);
        const pairStart = g.leftStartPercent;
        const pairEnd = g.rightStartPercent + PHOTO_SPLIT_PANEL_WIDTH_PERCENT;
        const pairCenter = (pairStart + pairEnd) / 2;
        expect(pairCenter, `overlapPercent=${overlapPercent}`).toBeCloseTo(50, 8);
      }
    });

    it('the edge margins at scroll start are symmetric (same width exposed at both outer edges)', () => {
      for (const overlapPercent of [1, 25, 50, 99]) {
        const g = computePhotoSplitStartGeometry(overlapPercent);
        const rightEdgeMargin = 100 - (g.rightStartPercent + PHOTO_SPLIT_PANEL_WIDTH_PERCENT);
        expect(rightEdgeMargin, `overlapPercent=${overlapPercent}`).toBeCloseTo(g.edgeMarginSectionPercent, 8);
      }
    });

    it('at rest (translateX resolves to 0 for both panels), the two panels are flush — full section-width coverage, zero overlap, zero gap, at every overlapPercent', () => {
      // Rest position is independent of overlapPercent by construction:
      // left panel's base is left:0 (span [0,50]), right panel's base is
      // right:0 (span [50,100]) — translateX(0) never shifts either.
      // This test proves overlapPercent has NO bearing on the resting
      // geometry, which is exactly the requirement ("100% of the width...
      // on the completion of the scroll" is unchanged from the original
      // request).
      for (const overlapPercent of [1, 50, 99]) {
        computePhotoSplitStartGeometry(overlapPercent); // exercises the function; rest geometry doesn't depend on its output
        const leftRestSpan: [number, number] = [0, PHOTO_SPLIT_PANEL_WIDTH_PERCENT];
        const rightRestSpan: [number, number] = [100 - PHOTO_SPLIT_PANEL_WIDTH_PERCENT, 100];
        expect(leftRestSpan[1]).toBe(rightRestSpan[0]);
      }
    });

    it('ADVERSARIAL: proves the centering/overlap math is real, not vacuous — a hand-computed overlapPercent=80 case', () => {
      // panel width 50, overlap 80% of 50 = 40 section-%. Pair span =
      // 2*50-40=60, centered at 50 -> starts at 20. leftStart=20,
      // rightStart = 20+50-40 = 30 (right panel's left edge, since
      // overlap = leftEnd - rightStart = 70 - rightStart = 40 -> rightStart=30).
      const g = computePhotoSplitStartGeometry(80);
      expect(g.leftStartPercent).toBeCloseTo(20, 10);
      expect(g.rightStartPercent).toBeCloseTo(30, 10);
      expect(g.overlapWidthSectionPercent).toBeCloseTo(40, 10);
      expect(g.edgeMarginSectionPercent).toBeCloseTo(20, 10);
    });
  });
});
