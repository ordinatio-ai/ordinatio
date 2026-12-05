// ===========================================
// PHOTO-SPLIT-REVEAL — CSS generator contract
// ===========================================
// Spec structural/geometric invariants are tested in
// choreography.test.ts; this file proves generatePhotoSplitCSS itself
// — the pure function that turns a validated spec into real CSS —
// produces correct output.
// ===========================================

import { describe, it, expect } from 'vitest';
import { PHOTO_SPLIT_CHOREOGRAPHY, computePhotoSplitStartGeometry } from './choreography';
import { generatePhotoSplitCSS } from './css';

describe('generatePhotoSplitCSS', () => {
  const css = generatePhotoSplitCSS(PHOTO_SPLIT_CHOREOGRAPHY);
  const geometry = computePhotoSplitStartGeometry(PHOTO_SPLIT_CHOREOGRAPHY.overlapPercent);

  it('declares the view-timeline on the section root', () => {
    expect(css).toContain(
      `${PHOTO_SPLIT_CHOREOGRAPHY.containerSelector} { view-timeline: ${PHOTO_SPLIT_CHOREOGRAPHY.timelineName} block; }`,
    );
  });

  it('animates transform, not width — a deliberate change from the prior version (see choreography.ts doc comment)', () => {
    expect(css).not.toContain('width: 50%;');
    expect(css).toContain('translateX');
  });

  it('the left keyframe slides in from the computed leftStartTranslatePercent to translateX(0)', () => {
    expect(css).toContain(`from { transform: translateX(${geometry.leftStartTranslatePercent}%); }`);
    const leftKeyframe = css.match(/@keyframes ocms-photo-split-slide-left \{([\s\S]*?)\n\}/)![1];
    expect(leftKeyframe).toContain('to   { transform: translateX(0%); }');
  });

  it('the right keyframe slides in from the computed rightStartTranslatePercent (negative) to translateX(0)', () => {
    expect(css).toContain(`from { transform: translateX(${geometry.rightStartTranslatePercent}%); }`);
    const rightKeyframe = css.match(/@keyframes ocms-photo-split-slide-right \{([\s\S]*?)\n\}/)![1];
    expect(rightKeyframe).toContain('to   { transform: translateX(0%); }');
  });

  it('the left and right keyframes are genuinely different (opposite-signed start values), not accidentally identical', () => {
    expect(geometry.leftStartTranslatePercent).not.toBe(geometry.rightStartTranslatePercent);
    expect(geometry.leftStartTranslatePercent).toBeCloseTo(-geometry.rightStartTranslatePercent, 10);
  });

  it('both photo panels animate on the same shared timeline and range', () => {
    const r = PHOTO_SPLIT_CHOREOGRAPHY.primaryRange;
    const matches = css.match(new RegExp(`animation-range:\\s*${r}`, 'g'));
    expect(matches?.length ?? 0).toBe(2);
    const timelineMatches = css.match(new RegExp(`animation-timeline:\\s*${PHOTO_SPLIT_CHOREOGRAPHY.timelineName}`, 'g'));
    expect(timelineMatches?.length ?? 0).toBe(2);
  });

  it('includes @supports fallback for browsers without animation-timeline, resetting both animation and transform', () => {
    expect(css).toContain('@supports not (animation-timeline: view())');
    expect(css).toMatch(/@supports not \(animation-timeline: view\(\)\) \{[\s\S]*animation:\s*none;\s*transform:\s*none;/);
  });

  it('the @supports fallback resets BOTH the photo panels AND their card-content siblings — not just the photos', () => {
    const supportsBlock = css.match(/@supports not \(animation-timeline: view\(\)\) \{([\s\S]*)\}\s*$/)![1];
    expect(supportsBlock).toContain(`${PHOTO_SPLIT_CHOREOGRAPHY.containerSelector}__photo--left`);
    expect(supportsBlock).toContain(`${PHOTO_SPLIT_CHOREOGRAPHY.containerSelector}__photo--right`);
    expect(supportsBlock).toContain(`${PHOTO_SPLIT_CHOREOGRAPHY.containerSelector}__card-content--left`);
    expect(supportsBlock).toContain(`${PHOTO_SPLIT_CHOREOGRAPHY.containerSelector}__card-content--right`);
  });

  it('each card-content shares the EXACT SAME animation rule as its own photo panel (comma-joined selector, not a separate copy) — the real fix for the cross-panel stacking-context bug WorldClass review found', () => {
    // WorldClass review (Architecture, sev7): a photo panel's own
    // scroll-driven transform animation gives it its OWN CSS stacking
    // context (per the Transforms spec, any non-`none` computed
    // transform does this, independent of z-index) — so a card-content
    // DESCENDANT of that panel would have its z-index compared only
    // WITHIN that one panel's own context, never against the OTHER
    // panel, letting the later-DOM-order photo visually cover the
    // other's text during their real overlap window. The fix: give
    // card-content its OWN copy of the identical animation via a
    // combined selector, so it moves in lockstep as a SIBLING (not a
    // descendant) of its photo — verified structurally here by
    // confirming both selectors share one rule, not two separate ones
    // that could silently drift apart from each other over time.
    const leftRuleMatch = css.match(/([^{]*\{\s*animation: ocms-photo-split-slide-left[\s\S]*?\})/);
    expect(leftRuleMatch).not.toBeNull();
    const leftSelectorLine = leftRuleMatch![1].split('{')[0];
    expect(leftSelectorLine).toContain(`${PHOTO_SPLIT_CHOREOGRAPHY.containerSelector}__photo--left`);
    expect(leftSelectorLine).toContain(`${PHOTO_SPLIT_CHOREOGRAPHY.containerSelector}__card-content--left`);
    const rightRuleMatch = css.match(/([^{]*\{\s*animation: ocms-photo-split-slide-right[\s\S]*?\})/);
    expect(rightRuleMatch).not.toBeNull();
    const rightSelectorLine = rightRuleMatch![1].split('{')[0];
    expect(rightSelectorLine).toContain(`${PHOTO_SPLIT_CHOREOGRAPHY.containerSelector}__photo--right`);
    expect(rightSelectorLine).toContain(`${PHOTO_SPLIT_CHOREOGRAPHY.containerSelector}__card-content--right`);
  });

  it('overlapPercent change propagates through both keyframes and nowhere leaves the old value behind', () => {
    const wider = { ...PHOTO_SPLIT_CHOREOGRAPHY, overlapPercent: 80 };
    const widerCss = generatePhotoSplitCSS(wider);
    const widerGeometry = computePhotoSplitStartGeometry(80);
    expect(widerCss).toContain(`from { transform: translateX(${widerGeometry.leftStartTranslatePercent}%); }`);
    expect(widerCss).toContain(`from { transform: translateX(${widerGeometry.rightStartTranslatePercent}%); }`);
    expect(widerCss).not.toContain(`translateX(${geometry.leftStartTranslatePercent}%)`);
  });

  it('a custom easing propagates to both animation shorthand declarations', () => {
    const eased = { ...PHOTO_SPLIT_CHOREOGRAPHY, easing: 'ease-out' };
    const easedCss = generatePhotoSplitCSS(eased);
    const leftMatches = easedCss.match(/animation: ocms-photo-split-slide-left ease-out both/g);
    const rightMatches = easedCss.match(/animation: ocms-photo-split-slide-right ease-out both/g);
    expect(leftMatches?.length ?? 0).toBe(1);
    expect(rightMatches?.length ?? 0).toBe(1);
  });

  it('left and right panels use their OWN separate keyframes — a deliberate change from the prior shared-keyframe version, since the two values now differ in sign, not just in which edge is pinned', () => {
    const leftKeyframeMatches = css.match(/@keyframes ocms-photo-split-slide-left/g);
    const rightKeyframeMatches = css.match(/@keyframes ocms-photo-split-slide-right/g);
    expect(leftKeyframeMatches?.length ?? 0).toBe(1);
    expect(rightKeyframeMatches?.length ?? 0).toBe(1);
    const leftUsageMatches = css.match(/animation: ocms-photo-split-slide-left/g);
    const rightUsageMatches = css.match(/animation: ocms-photo-split-slide-right/g);
    expect(leftUsageMatches?.length ?? 0).toBe(1);
    expect(rightUsageMatches?.length ?? 0).toBe(1);
  });
});
