// ===========================================
// SHOWROOM-BANNER — CSS generator
// ===========================================
// Pure function: ShowroomChoreography → CSS string.
// Produces the view-timeline declaration, four @keyframes,
// five animation assignments, and the @supports fallback.
// ===========================================

import type { ShowroomChoreography } from './choreography';

export function generateShowroomCSS(spec: ShowroomChoreography): string {
  const { timelineName, containerSelector, columnSlidePx, media, primaryRange, headingRange, mediaEasing } = spec;
  const resolvedMediaEasing = mediaEasing ?? 'linear';

  return `
${containerSelector} { view-timeline: ${timelineName} block; }

@keyframes ocms-showroom-border-draw {
  from { transform: scaleX(0); }
  to   { transform: scaleX(1); }
}
@keyframes ocms-showroom-col-left {
  from { transform: translateX(${columnSlidePx}px); }
  to   { transform: translateX(0); }
}
@keyframes ocms-showroom-col-right {
  from { transform: translateX(-${columnSlidePx}px); }
  to   { transform: translateX(0); }
}
@keyframes ocms-showroom-media-reveal {
  from { transform: scale(${media.startScale}); opacity: ${media.startOpacity}; }
  to   { transform: scale(${media.endScale});   opacity: ${media.endOpacity}; }
}

${containerSelector}__border {
  animation: ocms-showroom-border-draw linear both;
  animation-timeline: ${timelineName};
  animation-range: ${primaryRange};
}
${containerSelector}__col-left {
  animation: ocms-showroom-col-left linear both;
  animation-timeline: ${timelineName};
  animation-range: ${primaryRange};
}
${containerSelector}__col-right {
  animation: ocms-showroom-col-right linear both;
  animation-timeline: ${timelineName};
  animation-range: ${primaryRange};
}
${containerSelector}__media {
  animation: ocms-showroom-media-reveal ${resolvedMediaEasing} both;
  animation-timeline: ${timelineName};
  animation-range: ${primaryRange};
}
${containerSelector}__heading .ocms-line-mask .ocms-line {
  animation-timeline: ${timelineName};
  animation-range: ${headingRange};
}

@supports not (animation-timeline: view()) {
  ${containerSelector}__border { animation: none; transform: scaleX(1); }
  ${containerSelector}__col-left,
  ${containerSelector}__col-right { animation: none; transform: none; }
  ${containerSelector}__media {
    animation: none;
    transform: scale(${media.endScale});
    opacity: ${media.endOpacity};
  }
}
`.trim();
}
