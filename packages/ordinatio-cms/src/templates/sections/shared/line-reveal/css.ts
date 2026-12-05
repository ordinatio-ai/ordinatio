// ===========================================
// LINE-REVEAL — CSS generator
// ===========================================
// Pure function: LineRevealSpec → CSS string.
// Paired with ./spec.test.ts so that any spec which compiles here
// also satisfies the invariants (monotonic ranges, valid selectors,
// within-cover end percent).
// ===========================================

import type { LineRevealSpec } from './spec';

export function generateLineRevealCSS(spec: LineRevealSpec): string {
  const { timelineName, containerSelector, maxLines, firstLine, stagger } = spec;

  const lineRules: string[] = [];
  for (let i = 0; i < maxLines; i++) {
    const start = firstLine.start + i * stagger;
    const end = firstLine.end + i * stagger;
    lineRules.push(
      `${containerSelector} .ocms-line-mask:nth-child(${i + 1}) .ocms-line { animation-range: cover ${start}% cover ${end}%; }`,
    );
  }

  return `
${containerSelector} { view-timeline: ${timelineName} block; }
${containerSelector} .ocms-line-mask .ocms-line { animation-timeline: ${timelineName}; }
${lineRules.join('\n')}
`.trim();
}

/**
 * Collect all timeline names used across a set of specs. Used by the
 * cross-spec uniqueness test.
 */
export function collectTimelineNames(specs: LineRevealSpec[]): string[] {
  return specs.map((s) => s.timelineName);
}
