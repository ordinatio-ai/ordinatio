// ===========================================
// SCATTER-REVEAL — CSS generator
// ===========================================
// Pure function: ScatterChoreography → CSS string. Produces the
// view-timeline declaration, one @keyframes + one animation rule PER
// PHOTO (unlike photo-split-reveal's two symmetric panels, each of
// this section's 5 photos has its own independent start geometry — no
// two share a keyframe), and the @supports fallback. Static geometry
// (stage/panel layout, mobile collapse) lives in custom-sections.ts
// alongside this section's own render function, matching this
// package's established split (see photo-split-reveal/css.ts's own
// header comment for the precedent).
//
// The 5 keyframe/animation NAMES below (ocms-scatter-item-1 through
// -item-5) are deliberately spelled out as FULL LITERAL tokens at
// each call site, never built by concatenating a prefix with a
// runtime `photo.id` value (e.g. never `ocms-scatter-${photo.id}`).
// This package's own commit-time automation gate
// (automation.test.ts's "no orphaned @keyframes" check) statically
// regex-scans the RAW, UNEVALUATED source text of every .ts file
// under sections/ for keyframes declarations and their animation
// usages — it cannot evaluate a template-literal
// interpolation, so a name built via `${photo.id}` shows up in the
// scanned source as the literal substring "${photo" (truncated at the
// `$`), which can never match its own "used" counterpart and fails
// the gate as a false-positive orphan. Confirmed directly: an earlier
// version of this file built names via `${photo.id}` and the gate
// failed exactly this way. Same underlying lesson as this section's
// own choreography.ts/custom-sections.ts precedent for the scrim
// rules on photo-split-reveal (avoid combined/derived identifiers a
// text-based tool needs to parse) — just discovered here on a new
// axis (keyframe names, not selector lists).
// ===========================================

import type { ScatterChoreography, ScatterPoint, ScatterStartGeometry } from './choreography';
import { computeScatterStartGeometry } from './choreography';

function findPhoto(spec: ScatterChoreography, id: string) {
  const photo = spec.photos.find((p) => p.id === id);
  if (!photo) {
    throw new Error(`generateScatterCSS: spec is missing required photo id "${id}"`);
  }
  return photo;
}

export function generateScatterCSS(spec: ScatterChoreography): string {
  const { timelineName, containerSelector, primaryRange } = spec;
  const resolvedEasing = spec.easing ?? 'linear';
  const cluster: ScatterPoint = spec.clusterCenter;

  const g1: ScatterStartGeometry = computeScatterStartGeometry(findPhoto(spec, 'item-1'), cluster);
  const g2: ScatterStartGeometry = computeScatterStartGeometry(findPhoto(spec, 'item-2'), cluster);
  const g3: ScatterStartGeometry = computeScatterStartGeometry(findPhoto(spec, 'item-3'), cluster);
  const g4: ScatterStartGeometry = computeScatterStartGeometry(findPhoto(spec, 'item-4'), cluster);
  const g5: ScatterStartGeometry = computeScatterStartGeometry(findPhoto(spec, 'item-5'), cluster);

  const keyframes = `@keyframes ocms-scatter-item-1 {
  from { transform: translate(${g1.translateXPercent}%, ${g1.translateYPercent}%); }
  to   { transform: translate(0%, 0%); }
}
@keyframes ocms-scatter-item-2 {
  from { transform: translate(${g2.translateXPercent}%, ${g2.translateYPercent}%); }
  to   { transform: translate(0%, 0%); }
}
@keyframes ocms-scatter-item-3 {
  from { transform: translate(${g3.translateXPercent}%, ${g3.translateYPercent}%); }
  to   { transform: translate(0%, 0%); }
}
@keyframes ocms-scatter-item-4 {
  from { transform: translate(${g4.translateXPercent}%, ${g4.translateYPercent}%); }
  to   { transform: translate(0%, 0%); }
}
@keyframes ocms-scatter-item-5 {
  from { transform: translate(${g5.translateXPercent}%, ${g5.translateYPercent}%); }
  to   { transform: translate(0%, 0%); }
}`;

  const animationRules = `${containerSelector}__item--item-1 {
  animation: ocms-scatter-item-1 ${resolvedEasing} both;
  animation-timeline: ${timelineName};
  animation-range: ${primaryRange};
}
${containerSelector}__item--item-2 {
  animation: ocms-scatter-item-2 ${resolvedEasing} both;
  animation-timeline: ${timelineName};
  animation-range: ${primaryRange};
}
${containerSelector}__item--item-3 {
  animation: ocms-scatter-item-3 ${resolvedEasing} both;
  animation-timeline: ${timelineName};
  animation-range: ${primaryRange};
}
${containerSelector}__item--item-4 {
  animation: ocms-scatter-item-4 ${resolvedEasing} both;
  animation-timeline: ${timelineName};
  animation-range: ${primaryRange};
}
${containerSelector}__item--item-5 {
  animation: ocms-scatter-item-5 ${resolvedEasing} both;
  animation-timeline: ${timelineName};
  animation-range: ${primaryRange};
}`;

  return `
${containerSelector} { view-timeline: ${timelineName} block; }

${keyframes}

${animationRules}

@supports not (animation-timeline: view()) {
  ${containerSelector}__item--item-1,
  ${containerSelector}__item--item-2,
  ${containerSelector}__item--item-3,
  ${containerSelector}__item--item-4,
  ${containerSelector}__item--item-5 { animation: none; transform: none; }
}
`.trim();
}
