// ===========================================
// PRODUCT-GRID — parallax constraint validator
// ===========================================
// Pure functions that check whether a layout's parallax can run
// without overlap. Invariants:
//   - If two cards share ≥1 column, their vertical gap at rest must
//     exceed the worst-case displacement during scroll.
//   - Rule table, generalized 2026-09-16 for per-card amplitude
//     (previously every card shared one global amplitude A, so these
//     collapse to the simpler A/0/2A table when ampA===ampB===A —
//     verified by this file's own tests):
//        static + static                          → gap ≥ 0
//        static + parallax (either dir, amp X)    → gap ≥ X
//        parallax + parallax, same dir, amps X,Y  → gap ≥ |X − Y|
//        parallax + parallax, opp dir, amps X,Y   → gap ≥ X + Y
//
//     Derivation for "same dir, different amplitudes": each card's
//     offset over scroll progress t∈[0,1] is amp*(1−2t) (for 'up';
//     'down' is the negation). The gap between two same-direction
//     cards varies as restGap + (ampLower − ampUpper)*(1−2t), whose
//     minimum over t is restGap − |ampUpper − ampLower| — so equal
//     amplitudes canceling to a 0 requirement was a special case, not
//     the general rule; different speeds can still drift apart and
//     re-converge mid-scroll even though they move the same direction.
//
// A broken layout returns Violation[]. Call sites (tests) turn that
// into a failure with the specific pair and deficit.
// ===========================================

import { MEASUREMENT_VIEWPORT_WIDTH } from './layout';
import type { ProductGridLayout, ProductGridCard, ParallaxDirection } from './layout';

/**
 * Convert a vw-denominated amplitude into its real px equivalent AT
 * MEASUREMENT_VIEWPORT_WIDTH — the viewport `neutralTop`/`neutralBottom`
 * were actually captured at. `requiredGap()` below stays unit-agnostic
 * (its own tests pass plain numbers); this conversion happens only at
 * the one call site (`validateLayout`) that mixes an authored vw value
 * against a real px measurement, since comparing them directly would be
 * a unit mismatch (2026-09-16 — amplitude became vw-denominated for
 * consistency with `marginTop`, but `neutralTop`/`neutralBottom` stay
 * real px, since they're captured browser measurements, not authored
 * styling — see layout.ts's top-level doc comment).
 */
function ampToPx(vw: number): number {
  return (vw / 100) * MEASUREMENT_VIEWPORT_WIDTH;
}

export interface Violation {
  /** Human-readable pair identifier, e.g. "Card5↔Card8". */
  pair: string;
  /** Indices (1-based) of the two cards. */
  indices: [number, number];
  /** Overlapping columns, e.g. "10..12 (3 cols)". */
  sharedCols: string;
  /** Parallax pattern: 'static-vs-parallax' | 'same-direction' | 'opposite-direction'. */
  pattern: string;
  /** Minimum gap the pattern requires. */
  requiredGap: number;
  /** Actual measured gap at rest. */
  actualGap: number;
  /** requiredGap − actualGap (positive = violation). */
  deficit: number;
}

/**
 * Parse "start / end" grid-column syntax into inclusive column range.
 * E.g. "7 / 14" → { start: 7, end: 13 } (occupies cols 7..13).
 */
function parseColumn(value: string): { start: number; end: number } {
  const m = value.match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/);
  if (!m) throw new Error(`Invalid grid-column value: "${value}"`);
  const start = parseInt(m[1], 10);
  const endLine = parseInt(m[2], 10);
  return { start, end: endLine - 1 };
}

function columnOverlap(a: string, b: string): { start: number; end: number; count: number } | null {
  const A = parseColumn(a);
  const B = parseColumn(b);
  const start = Math.max(A.start, B.start);
  const end = Math.min(A.end, B.end);
  if (end < start) return null;
  return { start, end, count: end - start + 1 };
}

/**
 * Minimum neutral gap required for a column-sharing pair given their
 * parallax directions and EACH CARD'S OWN amplitude. See rule table +
 * derivation at top. `ampA`/`ampB` are ignored for a 'static' side.
 */
export function requiredGap(
  a: ParallaxDirection,
  ampA: number,
  b: ParallaxDirection,
  ampB: number,
): number {
  if (a === 'static' && b === 'static') return 0;
  if (a === 'static') return ampB;
  if (b === 'static') return ampA;
  if (a === b) return Math.abs(ampA - ampB);
  return ampA + ampB;
}

function patternLabel(a: ParallaxDirection, b: ParallaxDirection): string {
  if (a === 'static' && b === 'static') return 'both-static';
  if (a === 'static' || b === 'static') return 'static-vs-parallax';
  if (a === b) return 'same-direction';
  return 'opposite-direction';
}

/**
 * Validate every column-sharing pair in the layout. Returns all
 * violations (empty array = all constraints satisfied).
 */
export function validateLayout(layout: ProductGridLayout): Violation[] {
  const { amplitude, cards } = layout;
  const violations: Violation[] = [];

  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      const a = cards[i];
      const b = cards[j];
      const overlap = columnOverlap(a.column, b.column);
      if (!overlap) continue;

      const upper = a.neutralBottom <= b.neutralBottom ? a : b;
      const lower = upper === a ? b : a;
      const actualGap = lower.neutralTop - upper.neutralBottom;
      const ampUpper = ampToPx(upper.amplitude ?? amplitude);
      const ampLower = ampToPx(lower.amplitude ?? amplitude);
      const required = requiredGap(upper.parallax, ampUpper, lower.parallax, ampLower);

      if (actualGap < required) {
        violations.push({
          pair: `Card${i + 1}↔Card${j + 1}`,
          indices: [i + 1, j + 1],
          sharedCols: `${overlap.start}..${overlap.end} (${overlap.count} col${overlap.count === 1 ? '' : 's'})`,
          pattern: patternLabel(upper.parallax, lower.parallax),
          requiredGap: required,
          actualGap,
          deficit: required - actualGap,
        });
      }
    }
  }

  return violations;
}

/**
 * Format a violation list as a readable report. Used in test failures.
 */
export function formatViolations(violations: Violation[]): string {
  if (violations.length === 0) return 'No violations.';
  return violations
    .map(
      (v) =>
        `${v.pair}: shares ${v.sharedCols}. Pattern: ${v.pattern}. ` +
        `Required gap ≥ ${v.requiredGap}px, actual ${v.actualGap}px (deficit ${v.deficit}px).`,
    )
    .join('\n');
}
