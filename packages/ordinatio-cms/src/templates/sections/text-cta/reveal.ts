import type { LineRevealSpec } from '../shared/line-reveal/spec';

/**
 * Line-mask reveal for the text-cta section. The cover-range is
 * spread over the section's full ~1351px cover span (451px section +
 * 900px viewport), giving each line ~446px of scroll-distance for a
 * Lenis-matched pace. See ../shared/line-reveal/spec.ts for the type.
 */
export const TEXT_CTA_REVEAL: LineRevealSpec = {
  timelineName: '--feature-text-cta',
  containerSelector: '.ocms-text-cta',
  maxLines: 4,
  firstLine: { start: 15, end: 40 },
  stagger: 5,
};
