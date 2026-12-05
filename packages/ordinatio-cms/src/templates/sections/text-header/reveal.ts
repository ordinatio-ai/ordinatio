import type { LineRevealSpec } from '../shared/line-reveal/spec';

/**
 * Line-mask reveal for the text-header (page-level heading). The
 * section is short (~338px) so the cover range + viewport gives
 * ~1238px of scroll distance. Staggered slowly across 4 potential
 * lines — most instances are 1-2 lines, extras are harmless no-ops.
 */
export const TEXT_HEADER_REVEAL: LineRevealSpec = {
  timelineName: '--feature-text-header',
  containerSelector: '.ocms-text-header',
  maxLines: 4,
  firstLine: { start: 20, end: 45 },
  stagger: 5,
};
