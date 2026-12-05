// ===========================================
// SCATTER-REVEAL — CSS generator contract
// ===========================================
// Spec structural/geometric invariants are tested in
// choreography.test.ts; this file proves generateScatterCSS itself —
// the pure function that turns a validated spec into real CSS —
// produces correct output.
// ===========================================

import { describe, it, expect } from 'vitest';
import { SCATTER_REVEAL_CHOREOGRAPHY, computeScatterStartGeometry } from './choreography';
import { generateScatterCSS } from './css';

describe('generateScatterCSS', () => {
  const css = generateScatterCSS(SCATTER_REVEAL_CHOREOGRAPHY);

  it('declares the view-timeline on the section root', () => {
    expect(css).toContain(
      `${SCATTER_REVEAL_CHOREOGRAPHY.containerSelector} { view-timeline: ${SCATTER_REVEAL_CHOREOGRAPHY.timelineName} block; }`,
    );
  });

  it('emits exactly one @keyframes block per photo, each uniquely named after its photo id', () => {
    for (const photo of SCATTER_REVEAL_CHOREOGRAPHY.photos) {
      const matches = css.match(new RegExp(`@keyframes ocms-scatter-${photo.id}\\b`, 'g'));
      expect(matches?.length ?? 0, photo.id).toBe(1);
    }
  });

  it('each keyframe animates `transform: translate(...)`, from the computed start geometry to translate(0%, 0%)', () => {
    for (const photo of SCATTER_REVEAL_CHOREOGRAPHY.photos) {
      const g = computeScatterStartGeometry(photo, SCATTER_REVEAL_CHOREOGRAPHY.clusterCenter);
      const block = css.match(new RegExp(`@keyframes ocms-scatter-${photo.id} \\{([\\s\\S]*?)\\n\\}`))?.[1];
      expect(block, photo.id).toBeDefined();
      expect(block).toContain(`from { transform: translate(${g.translateXPercent}%, ${g.translateYPercent}%); }`);
      expect(block).toContain('to   { transform: translate(0%, 0%); }');
    }
  });

  it('no two photos\' keyframes are byte-identical — proves each photo genuinely gets its own distinct start geometry, not a shared/copy-pasted one', () => {
    const blocks = SCATTER_REVEAL_CHOREOGRAPHY.photos.map(
      (photo) => css.match(new RegExp(`@keyframes ocms-scatter-${photo.id} \\{[\\s\\S]*?\\n\\}`))![0],
    );
    const bodies = blocks.map((b) => b.replace(/ocms-scatter-item-\d/, 'X')); // strip the name itself, compare only the from/to values
    expect(new Set(bodies).size).toBe(bodies.length);
  });

  it('each photo gets its own animation rule targeting its own __item--<id> selector, on the shared timeline and range', () => {
    for (const photo of SCATTER_REVEAL_CHOREOGRAPHY.photos) {
      const selector = `${SCATTER_REVEAL_CHOREOGRAPHY.containerSelector}__item--${photo.id}`;
      const ruleMatch = css.match(new RegExp(`${selector.replace(/[.[\]]/g, '\\$&')} \\{([^}]*)\\}`));
      expect(ruleMatch, photo.id).not.toBeNull();
      const body = ruleMatch![1];
      expect(body).toContain(`animation: ocms-scatter-${photo.id}`);
      expect(body).toContain(`animation-timeline: ${SCATTER_REVEAL_CHOREOGRAPHY.timelineName}`);
      expect(body).toContain(`animation-range: ${SCATTER_REVEAL_CHOREOGRAPHY.primaryRange}`);
    }
  });

  it('includes @supports fallback resetting EVERY photo\'s animation and transform, not just some', () => {
    expect(css).toContain('@supports not (animation-timeline: view())');
    const supportsBlock = css.match(/@supports not \(animation-timeline: view\(\)\) \{([\s\S]*)\}\s*$/)![1];
    for (const photo of SCATTER_REVEAL_CHOREOGRAPHY.photos) {
      expect(supportsBlock, photo.id).toContain(`${SCATTER_REVEAL_CHOREOGRAPHY.containerSelector}__item--${photo.id}`);
    }
    expect(supportsBlock).toContain('animation: none; transform: none;');
  });

  it('a custom easing propagates to every photo\'s animation shorthand', () => {
    const eased = { ...SCATTER_REVEAL_CHOREOGRAPHY, easing: 'ease-out' };
    const easedCss = generateScatterCSS(eased);
    for (const photo of SCATTER_REVEAL_CHOREOGRAPHY.photos) {
      const matches = easedCss.match(new RegExp(`animation: ocms-scatter-${photo.id} ease-out both`, 'g'));
      expect(matches?.length ?? 0, photo.id).toBe(1);
    }
  });

  it('changing clusterCenter changes every photo\'s start geometry and the old values are nowhere left behind', () => {
    const moved = { ...SCATTER_REVEAL_CHOREOGRAPHY, clusterCenter: { x: 10, y: 10 } };
    const movedCss = generateScatterCSS(moved);
    for (const photo of SCATTER_REVEAL_CHOREOGRAPHY.photos) {
      const oldG = computeScatterStartGeometry(photo, SCATTER_REVEAL_CHOREOGRAPHY.clusterCenter);
      const newG = computeScatterStartGeometry(photo, moved.clusterCenter);
      expect(oldG).not.toEqual(newG);
      expect(movedCss).toContain(`from { transform: translate(${newG.translateXPercent}%, ${newG.translateYPercent}%); }`);
      expect(movedCss).not.toContain(`from { transform: translate(${oldG.translateXPercent}%, ${oldG.translateYPercent}%); }`);
    }
  });
});
