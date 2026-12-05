// ===========================================
// PHOTO-SPLIT-REVEAL — CSS generator
// ===========================================
// Pure function: PhotoSplitChoreography → CSS string.
// Produces the view-timeline declaration, two @keyframes (each panel's
// `transform: translateX(...)` moves from its computed starting offset
// — see choreography.ts's computePhotoSplitStartGeometry — in to
// translateX(0), i.e. flush against its own base edge, at rest), the
// animation assignments, and the @supports fallback. Geometry-only CSS
// (positioning/edge-anchoring of the photo panels, mobile collapse) lives
// in custom-sections.ts alongside this section's own render function,
// matching showroom-banner/duo-images's own split between "generated
// choreography" (here) and "static geometry" (the render-function file).
// CORRECTED 2026-09-26: this section has had no sticky container since
// 2026-09-23 (Max: "don't make it sticky") — the phrase "sticky
// container" here was stale, describing the pre-2026-09-23 design.
//
// TWO keyframes, not one shared keyframe — a deliberate change from the
// prior width-based version (which genuinely could share one keyframe,
// since both panels animated the IDENTICAL width value). Here the two
// panels' translateX values are equal in magnitude but OPPOSITE in
// sign — there is no single keyframe that could express both without
// CSS custom-property indirection, which would add real complexity for
// no benefit over two small, clearly-named keyframes.
//
// Each keyframe's animation is applied to TWO selectors — a photo panel
// AND its own card-content text block — not one. Corrected 2026-09-19
// (WorldClass review, Architecture, sev7) after an earlier version made
// card-content a DOM CHILD of its own .photo panel, reasoning that it
// would "inherit the panel's own transform automatically." That's true
// for MOTION, but it also inherits something unwanted: per the CSS
// Transforms spec, any element with a non-`none` computed `transform`
// establishes its OWN stacking context, regardless of position/z-index
// — and since animation-fill-mode:both keeps a real (non-`none`)
// transform value applied to .photo at all times (the 'from'/'to'
// keyframe values, never literally `none`), each .photo permanently
// isolates its own stacking context. card-content's z-index:2 was only
// ever being compared WITHIN that one panel's own isolated context
// (against that same panel's own img/scrim) — never against the OTHER
// panel — so cross-panel paint order fell back to plain DOM order
// between the two .photo elements, letting the later-DOM-order photo's
// opaque image visually cover the OTHER panel's own card-content during
// their real, substantial (overlapPercent-sized) overlap window.
// Fixed by making card-content a SIBLING of .photo instead (both direct
// children of .inner, see custom-sections.ts's own render function),
// and giving it the exact same animation/timeline/range as its
// corresponding photo (right here) so it still moves in perfect
// lockstep — but since it's no longer a descendant of the transform-
// isolated .photo, its own explicit z-index:2 is compared directly
// against BOTH .photo elements (each z-index:auto) at the SHARED
// .inner stacking context, where explicit positive z-index always wins
// over auto-tier siblings regardless of what stacking contexts those
// siblings internally create — restoring the real guarantee the first
// version only claimed.
// ===========================================

import type { PhotoSplitChoreography, PhotoSplitStartGeometry } from './choreography';
import { computePhotoSplitStartGeometry } from './choreography';

export function generatePhotoSplitCSS(spec: PhotoSplitChoreography): string {
  const { timelineName, containerSelector, overlapPercent, primaryRange, easing } = spec;
  const resolvedEasing = easing ?? 'linear';
  const geometry: PhotoSplitStartGeometry = computePhotoSplitStartGeometry(overlapPercent);
  const { leftStartTranslatePercent, rightStartTranslatePercent } = geometry;

  return `
${containerSelector} { view-timeline: ${timelineName} block; }

@keyframes ocms-photo-split-slide-left {
  from { transform: translateX(${leftStartTranslatePercent}%); }
  to   { transform: translateX(0%); }
}
@keyframes ocms-photo-split-slide-right {
  from { transform: translateX(${rightStartTranslatePercent}%); }
  to   { transform: translateX(0%); }
}

${containerSelector}__photo--left,
${containerSelector}__card-content--left {
  animation: ocms-photo-split-slide-left ${resolvedEasing} both;
  animation-timeline: ${timelineName};
  animation-range: ${primaryRange};
}
${containerSelector}__photo--right,
${containerSelector}__card-content--right {
  animation: ocms-photo-split-slide-right ${resolvedEasing} both;
  animation-timeline: ${timelineName};
  animation-range: ${primaryRange};
}

@supports not (animation-timeline: view()) {
  ${containerSelector}__photo--left,
  ${containerSelector}__photo--right,
  ${containerSelector}__card-content--left,
  ${containerSelector}__card-content--right { animation: none; transform: none; }
}
`.trim();
}
