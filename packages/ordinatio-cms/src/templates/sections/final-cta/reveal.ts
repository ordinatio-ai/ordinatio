import type { LineRevealSpec } from '../shared/line-reveal/spec';

/**
 * Line-mask reveal for the final-cta heading. Starts a bit later (28%)
 * and runs slightly longer per line (32pp) for a dramatic close.
 */
export const FINAL_CTA_REVEAL: LineRevealSpec = {
  timelineName: '--feature-final-cta',
  containerSelector: '.ocms-final-cta',
  maxLines: 4,
  firstLine: { start: 20, end: 45 },
  stagger: 5,
};
