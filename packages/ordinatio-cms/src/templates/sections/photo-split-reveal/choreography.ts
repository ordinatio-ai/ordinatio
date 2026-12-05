// ===========================================
// PHOTO-SPLIT-REVEAL — animation choreography spec
// ===========================================
// A 2-photo scroll-pinned reveal, built on the same view-timeline +
// animation-range technique as showroom-banner (see
// ../showroom-banner/choreography.ts) — a sticky-pinned container plays
// an animation as the section scrolls past.
//
// GEOMETRY, redesigned 2026-09-19 after live review of the built effect
// (Max, watching it scroll): the prior version pinned each panel's OUTER
// edge to the section's own edge for the ENTIRE animation and only
// animated the INNER edge's width — so at the very first frame, the
// panels had already "reached the edge," and scrolling only moved the
// midpoint between them. That is the opposite of what was actually
// wanted: photos should start pulled IN toward the section's own
// center, genuinely overlapping, and animate OUTWARD to the section's
// edges as the user scrolls — reaching the flush, full-width 50/50
// split only once the scroll completes.
//
// Each panel is now a FIXED 50% of the section's width for the entire
// animation (see PHOTO_SPLIT_PANEL_WIDTH_PERCENT below) — width itself
// never animates anymore. Only horizontal POSITION animates, via
// `transform: translateX(...)`, from a centered, overlapping starting
// position to `translateX(0)` (each panel's own base left:0 / right:0
// position — i.e. flush against its own section edge) at rest.
//
// This deliberately, visibly exposes the section's own background at
// BOTH outer edges during the scroll (a real, INTENTIONAL margin — see
// computePhotoSplitStartGeometry's `edgeMarginSectionPercent`), which
// narrows to exactly 0 by the end of the animation. This is not the
// same "background gap" bug the prior width-based technique's own doc
// comment was fixed to avoid — that fix was chasing a DIFFERENT,
// no-longer-current requirement (never expose background, at any point,
// including the start). The requirement changed: the edge margin at
// scroll start is now the whole point of the effect (a deliberate
// center-to-edge reveal), and it is proven below to close to exactly 0
// by the time the animation completes, matching the section's own
// "100% width/height on completion of the scroll" requirement, which is
// unchanged.
//
// TRADE-OFF (this one actually resolved in this rewrite's favor, unlike
// before): animating `transform` only, never `width`, means this
// technique is compositor-only — no layout recalculation on scroll-
// linked animation frames. The prior width-based technique deliberately
// traded that performance headroom away for a correctness guarantee
// this rewrite no longer needs (see above) — this version is both a
// closer match to the requested effect AND the cheaper technique.
//
// object-fit: cover — the earlier version disclosed a real,
// content-dependent "de-zoom" risk (a width-bound crop re-scaling
// visibly as the panel's own WIDTH animated). That risk is now
// structurally eliminated: each panel's width is constant throughout
// (only `transform` animates), so `object-fit: cover`'s crop never
// recomputes during the animation — the photo simply translates with
// its parent panel, pixel-for-pixel identical at every frame.
// ===========================================

/**
 * Each photo panel's fixed width, as a percentage of the section's own
 * width, for the ENTIRE animation (never animated). Must be exactly 50
 * — not a tunable constant — because the two panels' resting position
 * (translateX(0), i.e. left panel at left:0 / right panel at right:0)
 * is required to be a flush, gap-free, overlap-free 50/50 split; any
 * other fixed width would leave either a gap or an overlap at rest.
 */
export const PHOTO_SPLIT_PANEL_WIDTH_PERCENT = 50;

export interface PhotoSplitChoreography {
  /** Unique view-timeline name. Must start with '--'. */
  timelineName: string;
  /** Section root selector. Must start with '.'. */
  containerSelector: string;

  /**
   * How much of each panel's own width overlaps the OTHER panel at the
   * very start of the scroll-driven animation, as a percentage of a
   * single panel's own width (NOT the section's width). Must be
   * strictly greater than 0 (otherwise there is no motion at all — the
   * panels would already be resting flush, defeating the effect) and
   * strictly less than 100 (100 would mean the two panels start
   * perfectly coincident — stacked exactly on top of each other, with
   * the later one in DOM order fully hiding the earlier one, which is
   * never the intended "two overlapping but both visible photos" look).
   * The default (50) means each panel starts covering exactly half of
   * the OTHER panel's own width — a clearly visible overlap, not a
   * near-total stack, per Max's explicit request watching the built
   * effect ("maybe only 50% overlapped at the start").
   */
  overlapPercent: number;

  /**
   * CSS animation-range for both photos' translateX animation, on the
   * shared view-timeline. Same range-string convention as
   * showroom-banner's `primaryRange`.
   */
  primaryRange: string;

  /**
   * CSS timing function for the reveal. Defaults to 'linear' — a
   * constant, scroll-locked rate (matching col-left/col-right's own
   * default) so the photos' apparent speed is directly proportional to
   * scroll speed, not eased.
   */
  easing?: string;
}

export const PHOTO_SPLIT_CHOREOGRAPHY: PhotoSplitChoreography = {
  timelineName: '--photo-split',
  containerSelector: '.ocms-photo-split',
  overlapPercent: 50,
  // 'entry 0% entry 100%' — the WHOLE reveal plays during the section's
  // own scroll-in (entry) phase, starting the instant it first appears
  // and finishing the instant its entry phase completes. Two rounds of
  // direct feedback from Max shaped this, both 2026-09-19: (1) start
  // moved from 'entry 100%' to 'entry 0%' (the reveal used to sit frozen
  // at its overlapping starting position for the whole entry phase,
  // only beginning to move once entry completed — "let's have the action
  // start when they first appear"); (2) end moved from 'cover 55%' to
  // 'entry 100%' — even after fix (1), the end point was still LATER
  // than entry 100%, under THIS section's dimensions at the time (a
  // 220vh-tall, 100vh/100svh sticky-pinned wrapper — see the historical
  // account in this same block, below). Max: "by the time we get to 100%
  // of the scroll for the section, i want the animation complete. I
  // don't like how we have to continue to scroll for the animation to
  // complete." The fix compressed the entire motion (both the overlap-
  // to-center pull-in from fix (1) and the outward slide to flush) into
  // the entry phase alone.
  //
  // CORRECTED 2026-09-26 (independent review, both Architecture and Vibes
  // passes, caught this same staleness): the paragraph below is the
  // ORIGINAL 2026-09-19 geometric reasoning for why 'entry 100%' (not
  // 'cover 55%') was the right end point — kept verbatim for the
  // historical record, since it explains a real, still-correct decision.
  // It is NO LONGER an accurate description of this section's actual
  // shipped dimensions: custom-sections.ts removed the 220vh height and
  // the sticky-pinned wrapper entirely on 2026-09-23 (Max: "don't make it
  // sticky. i want the user to be able to continually scroll") — the
  // section is now a single, natural 100vh/100svh band with no extra
  // scroll runway and NO pinned dwell of any kind, static or otherwise.
  // `primaryRange: 'entry 0% entry 100%'` itself is UNAFFECTED and still
  // correct under the new, simpler dimensions (entry's own range is still
  // exactly the viewport height either way) — only the "why 100% beats
  // 55%" arithmetic below, and the closing sentence about a remaining
  // pinned dwell, describe a geometry that no longer exists.
  //
  // ORIGINAL 2026-09-19 REASONING (historical, see correction above):
  // this section's own dimensions (previously: 220vh height, 100vh/100svh
  // sticky viewport) put entry's own full length at exactly the viewport
  // height (100vh — the CSS Scroll-Driven Animations spec defines entry's
  // range length as min(subject height, viewport height), and this
  // subject was taller), and the total cover range at subject-height +
  // viewport-height = 320vh — so entry 100% = 100vh of scroll, while the
  // old cover 55% = 0.55*320 = 176vh of scroll: strictly later. Meaning
  // the section could already be fully pinned/settled and you'd still
  // have to keep scrolling for the photos to finish sliding apart. (The
  // paragraph that used to follow, describing a "remaining pinned dwell"
  // after entry 100%, described a real behavior of the OLD sticky design
  // and no longer applies now that there is no pin.)
  primaryRange: 'entry 0% entry 100%',
  easing: 'linear',
};

/**
 * The real geometric derivation behind the CSS this section generates —
 * a pure function so it can be independently verified by tests, rather
 * than trusted from the generated CSS string alone. Both panels are a
 * fixed PHOTO_SPLIT_PANEL_WIDTH_PERCENT wide throughout; only the
 * starting `transform: translateX(...)` value (as a percentage of the
 * panel's OWN width — the same unit `transform: translateX(%)` itself
 * uses) differs per panel, symmetric in sign.
 *
 * Derivation (all values in section-width percentage points unless
 * noted): let w = PHOTO_SPLIT_PANEL_WIDTH_PERCENT, o = overlapPercent.
 * At rest, left panel spans [0, w] and right panel spans [100-w, 100] —
 * flush by construction since w is fixed at exactly 50. At scroll
 * start, the two panels must (a) overlap by exactly `o`% of a single
 * panel's own width, and (b) be centered as a pair on the section's own
 * 50% mark. Solving both constraints simultaneously, for a general w,
 * gives `leftStartPercent = 50 - w + (w*o)/200`; this collapses to the
 * simpler `o/4` below ONLY because w is a fixed constant at exactly 50
 * (substituting w=50 gives 50-50+o/4 = o/4) — not a general identity
 * for any w:
 *   leftStartPercent  = (o / 4)               [left panel's left edge, at w=50]
 *   rightStartPercent = (100 - w) - (o / 4)   [right panel's left edge]
 * translateX is expressed as a percentage of the PANEL's own width (w),
 * so the translateX value that produces a given section-percent shift
 * `s` is `(s / w) * 100`. Substituting (again specific to w=50):
 *   leftStartTranslatePercent  =  (o / 2)
 *   rightStartTranslatePercent = -(o / 2)
 * The left/right SYMMETRY (equal magnitude, opposite sign) does hold
 * for any w, by the centered-pair constraint alone — only the specific
 * `o/4`/`o/2` coefficients above are w=50-specific. Verified directly in
 * this function's own return value, not asserted.
 */
export interface PhotoSplitStartGeometry {
  /** Left panel's left edge position at scroll start, as % of section width. */
  leftStartPercent: number;
  /** Right panel's left edge position at scroll start, as % of section width. */
  rightStartPercent: number;
  /** translateX(%) value (relative to the panel's OWN width) the left panel starts at. */
  leftStartTranslatePercent: number;
  /** translateX(%) value (relative to the panel's OWN width) the right panel starts at. */
  rightStartTranslatePercent: number;
  /** The two panels' overlap width at scroll start, as % of section width. */
  overlapWidthSectionPercent: number;
  /** The empty margin exposing the section's own background at EACH outer edge at scroll start, as % of section width. Symmetric by construction. */
  edgeMarginSectionPercent: number;
}

export function computePhotoSplitStartGeometry(overlapPercent: number): PhotoSplitStartGeometry {
  // Enforced here, not just documented on the interface/spec-level
  // `assertValid` in the test file — this function is the one thing
  // css.ts actually calls, so a caller that skips spec-level validation
  // (or a future direct call from elsewhere) must not silently produce
  // a degenerate/nonsensical geometry.
  if (!(overlapPercent > 0 && overlapPercent < 100)) {
    throw new Error(`overlapPercent must be > 0 and < 100, got ${overlapPercent}`);
  }
  const w = PHOTO_SPLIT_PANEL_WIDTH_PERCENT;
  const half = overlapPercent / 2;
  const leftStartTranslatePercent = half;
  const rightStartTranslatePercent = -half;
  const leftStartPercent = (leftStartTranslatePercent / 100) * w;
  const rightStartPercent = (100 - w) + (rightStartTranslatePercent / 100) * w;
  const overlapWidthSectionPercent = (leftStartPercent + w) - rightStartPercent;
  const edgeMarginSectionPercent = leftStartPercent;
  return {
    leftStartPercent,
    rightStartPercent,
    leftStartTranslatePercent,
    rightStartTranslatePercent,
    overlapWidthSectionPercent,
    edgeMarginSectionPercent,
  };
}
