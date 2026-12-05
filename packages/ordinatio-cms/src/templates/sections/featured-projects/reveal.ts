import type { LineRevealSpec } from '../shared/line-reveal/spec';

/**
 * Line-mask reveal for the featured-projects heading. Heading is only
 * 2 lines; extra rules beyond that are harmless. Starts later (25%)
 * because the section is short (587px) and needs room for the section
 * to enter before the reveal fires.
 */
export const FEATURED_PROJECTS_REVEAL: LineRevealSpec = {
  timelineName: '--feature-featured-projects',
  containerSelector: '.ocms-featured-projects',
  maxLines: 2,
  firstLine: { start: 20, end: 45 },
  stagger: 5,
};
