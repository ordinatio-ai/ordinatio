import type { LineRevealSpec } from '../shared/line-reveal/spec';

/**
 * Line-mask reveal for the client-story quote. 6 lines with a tighter
 * 4% stagger so the large quote reads as a continuous flow rather
 * than a discrete line-by-line reveal.
 */
export const CLIENT_STORY_REVEAL: LineRevealSpec = {
  timelineName: '--feature-client-story',
  containerSelector: '.ocms-client-story',
  maxLines: 6,
  firstLine: { start: 13, end: 38 },
  stagger: 4,
};
