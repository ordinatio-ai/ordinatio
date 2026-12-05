// ===========================================
// SHOWROOM-BANNER — animation choreography spec
// ===========================================
// The showroom section is a 200vh sticky-pin section where five
// elements animate in concert as the user scrolls through:
//
//   1. Horizontal border line draws from center (scaleX 0 → 1)
//   2. Left column slides in from +Npx (translateX)
//   3. Right column slides in from -Npx (translateX)
//   4. Background media scales up + fades down (scale + opacity)
//   5. Heading line-masks reveal (translateY 200% → 0%)
//
// All five share the same view-timeline. This spec encodes the
// parameters a designer would tweak, and ./css.ts generates the
// full CSS block from it.
// ===========================================

export interface ShowroomChoreography {
  /** Unique view-timeline name. Must start with '--'. */
  timelineName: string;
  /** Section root selector. Must start with '.'. */
  containerSelector: string;

  /**
   * Single-side horizontal slide amplitude for both left and right
   * columns (px). Left column starts at +N, right at -N, both settle
   * to 0 as the user scrolls.
   */
  columnSlidePx: number;

  /**
   * Background media element's scale + opacity endpoints. Scale grows
   * as the user scrolls; opacity fades so text remains legible when
   * the media is fully zoomed in.
   */
  media: {
    startScale: number;
    endScale: number;
    startOpacity: number;
    endOpacity: number;
  };

  /**
   * CSS animation-range for the border, columns, and media
   * (the four elements that animate in lockstep during the
   * sticky pinning phase).
   */
  primaryRange: string;

  /**
   * Separate animation-range for the heading line-mask reveal.
   * Typically ends a bit earlier than `primaryRange` so the copy
   * is readable by the time the media is at full scale.
   */
  headingRange: string;

  /**
   * CSS timing function for the media scale+fade animation only.
   * Defaults to 'linear'. Use ease-in curves for a snap-to-full feel.
   */
  mediaEasing?: string;
}

export const SHOWROOM_CHOREOGRAPHY: ShowroomChoreography = {
  timelineName: '--showroom',
  containerSelector: '.ocms-showroom',
  columnSlidePx: 58.5,
  media: {
    startScale: 0.55,
    endScale: 1.0,
    startOpacity: 0.0,
    endOpacity: 0.85,
  },
  // Section is 300vh; cover 50% = ~100vh of scroll after section top hits viewport top.
  // Animation completes at the midpoint of sticky, leaving ~100vh of dwell at full size.
  primaryRange: 'entry 100% cover 50%',
  headingRange: 'entry 100% cover 48%',
  // Ease-in: image stays small then rushes to full size — snappy arrival.
  mediaEasing: 'cubic-bezier(0.4, 0, 1, 1)',
};
