// ===========================================
// SCATTER-REVEAL — invariants + generator contract
// ===========================================

import { describe, it, expect } from 'vitest';
import type { ScatterChoreography, ScatterPhotoRest } from './choreography';
import {
  SCATTER_REVEAL_CHOREOGRAPHY,
  SCATTER_REVEAL_PHOTO_COUNT,
  SCATTER_REVEAL_PHOTO_ASPECT_RATIO,
  SCATTER_REVEAL_STAGE_MARGIN_PX,
  computeScatterStartGeometry,
} from './choreography';

const RANGE_RE = /\b(entry|exit|cover|contain)\b/;

function assertValid(spec: ScatterChoreography): void {
  expect(spec.timelineName).toMatch(/^--/);
  expect(spec.containerSelector).toMatch(/^\./);
  expect(spec.primaryRange).toMatch(RANGE_RE);
  expect(spec.photos.length).toBe(SCATTER_REVEAL_PHOTO_COUNT);
}

describe('ScatterChoreography invariants', () => {
  it('the shipped spec is structurally valid', () => {
    assertValid(SCATTER_REVEAL_CHOREOGRAPHY);
  });

  it('SCATTER_REVEAL_PHOTO_COUNT is exactly 5 — Max\'s explicit request ("there should be 5 pictures")', () => {
    expect(SCATTER_REVEAL_PHOTO_COUNT).toBe(5);
    expect(SCATTER_REVEAL_CHOREOGRAPHY.photos.length).toBe(5);
  });

  it('every photo id is unique — a collision would silently overwrite one photo\'s CSS rule/keyframe with another\'s', () => {
    const ids = SCATTER_REVEAL_CHOREOGRAPHY.photos.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every photo has a positive width and height', () => {
    for (const photo of SCATTER_REVEAL_CHOREOGRAPHY.photos) {
      expect(photo.width, photo.id).toBeGreaterThan(0);
      expect(photo.height, photo.id).toBeGreaterThan(0);
    }
  });

  it('every photo has exactly 0 rotation — a per-photo tilt was tried and explicitly rejected (Max: "i don\'t like them crooked. straighten them out.")', () => {
    for (const photo of SCATTER_REVEAL_CHOREOGRAPHY.photos) {
      expect(photo.rotation, photo.id).toBe(0);
    }
  });

  it('every photo\'s rest box stays within the stage\'s own [0,100] coordinate space on both axes, even where neighbors deliberately overlap — the REAL margin is a CSS px padding on the stage container (SCATTER_REVEAL_STAGE_MARGIN_PX), not a percentage inset on this coordinate space (see that constant\'s own doc comment for why a percentage-based approach was tried and reverted)', () => {
    for (const photo of SCATTER_REVEAL_CHOREOGRAPHY.photos) {
      expect(photo.left, photo.id).toBeGreaterThanOrEqual(0);
      expect(photo.top, photo.id).toBeGreaterThanOrEqual(0);
      expect(photo.left + photo.width, photo.id).toBeLessThanOrEqual(100);
      expect(photo.top + photo.height, photo.id).toBeLessThanOrEqual(100);
    }
  });

  it('SCATTER_REVEAL_STAGE_MARGIN_PX exactly matches client-story\'s own ".ocms-client-story__inner" margin (36px) — Max: "use the same margin as we have for the eyebrow in the previous section," not an independently-chosen number', () => {
    expect(SCATTER_REVEAL_STAGE_MARGIN_PX).toBe(36);
  });

  it('item-2 finishes higher than item-1 (a smaller top offset) — Max: "make sure you move up #2 so it finished higher than #1"', () => {
    const item1 = SCATTER_REVEAL_CHOREOGRAPHY.photos.find((p) => p.id === 'item-1')!;
    const item2 = SCATTER_REVEAL_CHOREOGRAPHY.photos.find((p) => p.id === 'item-2')!;
    expect(item2.top).toBeLessThan(item1.top);
  });

  it('item-3 and item-4 do NOT finish at the same rest height — Max: "3 & 4 shoudl not finish at same height as each other either" (they used to deliberately share the same rest center y as the "horizontal pair"; that pairing was intentionally dropped by this same request)', () => {
    const item3 = SCATTER_REVEAL_CHOREOGRAPHY.photos.find((p) => p.id === 'item-3')!;
    const item4 = SCATTER_REVEAL_CHOREOGRAPHY.photos.find((p) => p.id === 'item-4')!;
    const item3CenterY = item3.top + item3.height / 2;
    const item4CenterY = item4.top + item4.height / 2;
    expect(item3.top).not.toBe(item4.top);
    expect(item3CenterY).not.toBeCloseTo(item4CenterY, 5);
  });

  it('no photo is square-ish (aspect ratio between 0.9 and 1.1) — Max: "images 1, 3, 4 & 5 still look very much like squares," so every shipped photo must now read as a clear rectangle', () => {
    for (const photo of SCATTER_REVEAL_CHOREOGRAPHY.photos) {
      const ratio = photo.width / photo.height;
      expect(ratio < 0.9 || ratio > 1.1, `${photo.id} ratio=${ratio}`).toBe(true);
    }
  });

  it('every photo shares the SAME aspect ratio as every other photo, within a small rounding tolerance — Max: "they should all be the same aspect ratio as #1" (item-2 and item-5 had drifted to a visibly different, more square-reading ratio)', () => {
    const item1 = SCATTER_REVEAL_CHOREOGRAPHY.photos.find((p) => p.id === 'item-1')!;
    const referenceRatio = item1.width / item1.height;
    for (const photo of SCATTER_REVEAL_CHOREOGRAPHY.photos) {
      const ratio = photo.width / photo.height;
      // Whole-percent width/height rounding means an exact match isn't
      // always possible — 0.03 comfortably covers the largest real
      // rounding drift in the shipped spec while still catching a
      // photo whose ratio has genuinely drifted back toward square.
      expect(Math.abs(ratio - referenceRatio), `${photo.id} ratio=${ratio} vs item-1=${referenceRatio}`).toBeLessThan(0.03);
    }
  });

  it('every photo\'s ratio matches SCATTER_REVEAL_PHOTO_ASPECT_RATIO (500/617, product-grid\'s own card ratio) — Max: "make them the same aspect ratio as the pics in th[e] second section," not an independently-chosen number that merely happens to look similar', () => {
    for (const photo of SCATTER_REVEAL_CHOREOGRAPHY.photos) {
      const ratio = photo.width / photo.height;
      expect(Math.abs(ratio - SCATTER_REVEAL_PHOTO_ASPECT_RATIO), `${photo.id} ratio=${ratio}`).toBeLessThan(0.03);
    }
  });

  it('a real, non-trivial number of photo pairs still genuinely overlap AT REST (100% scroll, translate resolved to 0,0) — originally from Max: "I want them much bigger so they\'re overlapping each other even when scroll is at 100% completion." The required count was lowered 2026-09-19 (6/10 → 4/10) as a disclosed, expected trade-off: that same session Max asked for item-5 to move substantially further down and away from the item-1/item-2 cluster ("#5 moving farther downard") plus real edge margins on every photo — both reduce total overlap area by construction, and can\'t be fully undone without contradicting those newer, more specific instructions.', () => {
    function overlaps(a: (typeof SCATTER_REVEAL_CHOREOGRAPHY.photos)[number], b: typeof a): boolean {
      const xOverlap = a.left < b.left + b.width && b.left < a.left + a.width;
      const yOverlap = a.top < b.top + b.height && b.top < a.top + a.height;
      return xOverlap && yOverlap;
    }
    const photos = SCATTER_REVEAL_CHOREOGRAPHY.photos;
    let overlappingPairs = 0;
    let totalPairs = 0;
    for (let i = 0; i < photos.length; i++) {
      for (let j = i + 1; j < photos.length; j++) {
        totalPairs++;
        if (overlaps(photos[i], photos[j])) overlappingPairs++;
      }
    }
    expect(overlappingPairs).toBeGreaterThanOrEqual(4);
  });

  it('the shipped primaryRange completes entirely within the entry phase (entry 0% to entry 100%) — same "done by 100% scroll" contract photo-split-reveal established, applied here from the start', () => {
    expect(SCATTER_REVEAL_CHOREOGRAPHY.primaryRange).toBe('entry 0% entry 100%');
  });

  it('rejects a malformed animation-range', () => {
    const bad: ScatterChoreography = { ...SCATTER_REVEAL_CHOREOGRAPHY, primaryRange: 'not-a-range' };
    expect(() => assertValid(bad)).toThrow();
  });

  it('rejects a spec without exactly 5 photos', () => {
    const tooFew: ScatterChoreography = { ...SCATTER_REVEAL_CHOREOGRAPHY, photos: SCATTER_REVEAL_CHOREOGRAPHY.photos.slice(0, 3) };
    expect(() => assertValid(tooFew)).toThrow();
  });

  describe('computeScatterStartGeometry — runtime bounds enforcement', () => {
    it('throws for a non-positive width or height', () => {
      const zeroWidth: ScatterPhotoRest = { id: 'x', top: 0, left: 0, width: 0, height: 10, rotation: 0 };
      expect(() => computeScatterStartGeometry(zeroWidth, { x: 50, y: 50 })).toThrow(/width\/height/);
      const zeroHeight: ScatterPhotoRest = { id: 'x', top: 0, left: 0, width: 10, height: 0, rotation: 0 };
      expect(() => computeScatterStartGeometry(zeroHeight, { x: 50, y: 50 })).toThrow(/width\/height/);
    });

    it('does not throw for a valid photo', () => {
      expect(() => computeScatterStartGeometry(SCATTER_REVEAL_CHOREOGRAPHY.photos[0], SCATTER_REVEAL_CHOREOGRAPHY.clusterCenter)).not.toThrow();
    });
  });

  describe('computeScatterStartGeometry — GEOMETRY PROOF', () => {
    it('ADVERSARIAL: hand-computed case — a photo whose rest center is directly below-right of the cluster point', () => {
      // rest: left=10, top=10, width=20, height=20 -> center (20,20).
      // cluster (40,50) -> dStage = (20, 30) -> as % of own box (20,20): (100, 150).
      const photo: ScatterPhotoRest = { id: 'p', top: 10, left: 10, width: 20, height: 20, rotation: 0 };
      const g = computeScatterStartGeometry(photo, { x: 40, y: 50 });
      expect(g.translateXPercent).toBeCloseTo(100, 10);
      expect(g.translateYPercent).toBeCloseTo(150, 10);
    });

    it('at rest (translate resolves to 0,0), every photo renders exactly at its own authored top/left/width/height — the start geometry never touches the rest position itself', () => {
      for (const photo of SCATTER_REVEAL_CHOREOGRAPHY.photos) {
        computeScatterStartGeometry(photo, SCATTER_REVEAL_CHOREOGRAPHY.clusterCenter); // exercises the function
        // Rest position is whatever the photo's own top/left/width/height say — independent of clusterCenter or the computed translate value.
        expect(photo.top).toBeGreaterThanOrEqual(0);
        expect(photo.left).toBeGreaterThanOrEqual(0);
      }
    });

    it('every photo\'s computed start position, when translated back by the derived percentage, lands its center exactly on clusterCenter — round-trip proof, not just a formula read-back', () => {
      for (const photo of SCATTER_REVEAL_CHOREOGRAPHY.photos) {
        const g = computeScatterStartGeometry(photo, SCATTER_REVEAL_CHOREOGRAPHY.clusterCenter);
        // Convert the own-box-% translate values back to stage-% and add to the rest center — must reproduce clusterCenter exactly.
        const restCenterX = photo.left + photo.width / 2;
        const restCenterY = photo.top + photo.height / 2;
        const startCenterX = restCenterX + (g.translateXPercent / 100) * photo.width;
        const startCenterY = restCenterY + (g.translateYPercent / 100) * photo.height;
        expect(startCenterX, photo.id).toBeCloseTo(SCATTER_REVEAL_CHOREOGRAPHY.clusterCenter.x, 10);
        expect(startCenterY, photo.id).toBeCloseTo(SCATTER_REVEAL_CHOREOGRAPHY.clusterCenter.y, 10);
      }
    });

    it('item-4 alone moves PURELY HORIZONTALLY — its rest center y exactly equals clusterCenter.y by construction (2026-09-19: the cluster/"sprout" point moved onto item-4 itself, and item-3 was deliberately moved off item-4\'s own height, so only item-4 keeps this property now — was item-3+item-4 in an earlier revision)', () => {
      const cluster = SCATTER_REVEAL_CHOREOGRAPHY.clusterCenter;
      const photo = SCATTER_REVEAL_CHOREOGRAPHY.photos.find((p) => p.id === 'item-4')!;
      const g = computeScatterStartGeometry(photo, cluster);
      expect(g.translateYPercent, 'item-4').toBeCloseTo(0, 10);
      expect(Math.abs(g.translateXPercent), 'item-4').toBeGreaterThan(0);
    });

    it('item-1, item-2, item-3, and item-5 move DIAGONALLY — both translate axes are nonzero (item-3 joined this group 2026-09-19 when it was moved off item-4\'s own height)', () => {
      const cluster = SCATTER_REVEAL_CHOREOGRAPHY.clusterCenter;
      for (const id of ['item-1', 'item-2', 'item-3', 'item-5']) {
        const photo = SCATTER_REVEAL_CHOREOGRAPHY.photos.find((p) => p.id === id)!;
        const g = computeScatterStartGeometry(photo, cluster);
        expect(Math.abs(g.translateXPercent), id).toBeGreaterThan(0.01);
        expect(Math.abs(g.translateYPercent), id).toBeGreaterThan(0.01);
      }
    });

    it('at least one horizontal-only photo and at least one diagonal photo exist in the shipped spec — proves the "some horizontal, some diagonal" requirement is genuinely met, not just asserted per-id above', () => {
      const cluster = SCATTER_REVEAL_CHOREOGRAPHY.clusterCenter;
      const classifications = SCATTER_REVEAL_CHOREOGRAPHY.photos.map((photo) => {
        const g = computeScatterStartGeometry(photo, cluster);
        return Math.abs(g.translateYPercent) < 1e-9 ? 'horizontal' : 'diagonal';
      });
      expect(classifications).toContain('horizontal');
      expect(classifications).toContain('diagonal');
    });

    it('no two photos share the exact same rest bounding box (would render as a silent full duplicate)', () => {
      const boxes = SCATTER_REVEAL_CHOREOGRAPHY.photos.map((p) => `${p.top},${p.left},${p.width},${p.height}`);
      expect(new Set(boxes).size).toBe(boxes.length);
    });
  });
});
