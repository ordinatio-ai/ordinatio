// ===========================================
// LINE-REVEAL — shared spec type
// ===========================================
// Many the reference design sections use the same animation pattern:
// each visual line of a heading lives inside a .ocms-line-mask
// (overflow: clip) wrapping a .ocms-line that translates from
// translateY(200%) to translateY(0%) as the section crosses the
// viewport. The per-section customization is limited to four
// numbers + a unique timeline name. This spec encodes that.
//
// See ./css.ts for the pure generator and ./spec.test.ts for
// the invariants this type is allowed to express.
// ===========================================

export interface LineRevealSpec {
  /**
   * Unique CSS view-timeline name for this section's line-mask
   * reveal. Must start with '--'. No two specs may share a name.
   * Example: '--feature-text-cta'.
   */
  timelineName: string;

  /**
   * CSS class selector for the section root that owns the timeline.
   * Must start with '.'. Example: '.ocms-text-cta'.
   */
  containerSelector: string;

  /**
   * Number of visual lines to generate per-child CSS rules for.
   * If the heading has fewer lines than this, extra rules are
   * harmless no-ops. If it has more, the extras get no reveal —
   * raise this number.
   */
  maxLines: number;

  /**
   * Animation-range for line 1, in cover-percent units.
   * `start` is when the line begins revealing; `end` is when it
   * finishes. The range spans cover 0% (section bottom enters
   * viewport bottom) to cover 100% (section top exits viewport top).
   */
  firstLine: { start: number; end: number };

  /**
   * Percentage-point step added to both start and end for each
   * subsequent line. Must be > 0 (later lines reveal later).
   * The N-th line's range = { start + (N-1)*stagger, end + (N-1)*stagger }.
   */
  stagger: number;
}
