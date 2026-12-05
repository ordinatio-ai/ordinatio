// ===========================================
// DUO-IMAGES — CSS generator
// ===========================================

import type { DuoParallaxSpec } from './parallax';

export function generateDuoCSS(spec: DuoParallaxSpec): string {
  const targetSelector =
    spec.imageIndex === 0 ? '.ocms-duo__img:first-child' : '.ocms-duo__img:last-child';

  return `
@keyframes ocms-duo-parallax {
  from { transform: translateY(0); }
  to   { transform: translateY(${spec.amplitude}px); }
}
${targetSelector} {
  animation: ocms-duo-parallax linear both;
  animation-timeline: view();
  animation-range: cover 0% cover 100%;
}
@supports not (animation-timeline: view()) {
  ${targetSelector} { animation: none; transform: none; }
}
`.trim();
}
