// ===========================================
// SCATTER-REVEAL — animation choreography spec
// ===========================================
// A scroll-driven two-panel section: 5 photos on the left start
// visually clustered together near a shared center point, then
// scatter out to their own individual rest positions as the user
// scrolls — some purely horizontally, some diagonally (both axes
// moving). The right panel is a plain, non-animated content block —
// no CSS animation is ever applied to it (Max: "the other side is
// going to be fixed text saying 'Where to Begin'").
//
// NOT sticky-pinned — corrected 2026-09-19 after Max watched the
// built effect and asked for the pin removed entirely: "at the end of
// the scroll i don't want any hold up or delay when scrolling to the
// next section." An earlier version used the same sticky-pin
// technique as photo-split-reveal (section height > viewport height,
// a position:sticky child holding the animated content) — that
// technique ALWAYS leaves a real "dwell" window after the reveal
// finishes and before the pin releases, exactly equal to (section
// height − viewport height), because the CSS Scroll-Driven Animations
// spec caps the 'entry' phase's own length at min(subject height,
// viewport height) — so any EXTRA section height beyond one viewport
// never lengthens the animation itself, it only adds idle held-still
// scroll afterward. The fix: this section is now exactly one viewport
// tall (100vh/100svh, no sticky, no separate pin layer) — the 'entry'
// phase then spans the section's ENTIRE height by construction, so
// the reveal finishes exactly as the section's own bottom edge
// reaches the viewport's bottom edge, with zero scroll left over
// before the next section begins. `view-timeline`/`animation-range`
// still work identically without position:sticky — a view() timeline
// only depends on the subject's scroll position within its nearest
// scrollport, never on whether it happens to be sticky-positioned.
// Still keeps the SAME "complete by 100% scroll" contract
// (primaryRange 'entry 0% entry 100%') that photo-split-reveal's own
// history established (2026-09-19: "by the time we get to 100% of the
// scroll for the section, i want the animation complete") — that
// requirement is unaffected by removing the pin, only the DWELL
// afterward is what changed.
//
// Each photo's REST position (top/left/width/height, all as % of the
// STAGE — the left panel's own box, not the section or viewport) is
// the single source of truth for both its static CSS and its
// animation's END state (`transform: translate(0,0)`, i.e. exactly at
// its authored position). The START state is DERIVED, not authored —
// computeScatterStartGeometry() below computes the `translate(x%, y%)`
// value (percentages of the PHOTO'S OWN box, matching CSS `translate`
// semantics and photo-split-reveal's own established convention) that
// places that photo's rendered CENTER at the shared `clusterCenter`
// point. This guarantees the "clustered together" starting look stays
// mathematically consistent with wherever a photo's rest position is
// authored, rather than requiring two independently-hand-tuned numbers
// per photo that could silently drift apart.
// ===========================================

/** A single photo's rest (scroll-complete) position, in % of the STAGE (left panel) box. */
export interface ScatterPhotoRest {
  /** Stable identity for this photo slot, e.g. 'item-1'. Used for CSS class + keyframe naming. */
  id: string;
  /** Top offset, % of stage height. */
  top: number;
  /** Left offset, % of stage width. */
  left: number;
  /** Width, % of stage width. */
  width: number;
  /** Height, % of stage height. */
  height: number;
  /**
   * A fixed (never animated) tilt, in degrees, applied to this photo's
   * own frame element. Currently 0 for every shipped photo — Max
   * tried a per-photo tilt (2026-09-19, "polaroids on a table"), then
   * rejected it directly ("i don't like them crooked. straighten them
   * out."). The field is kept rather than removed: it's a real,
   * tested, working mechanism, and rotate(0deg) is a harmless no-op.
   * Deliberately a SEPARATE, static `rotate()` on the frame element,
   * not baked into the scroll-driven `translate()` keyframes on the
   * outer positioned element — CSS `transform` only holds one value
   * per element, and the outer element's transform is already fully
   * owned by the scroll animation (see css.ts), so the tilt lives one
   * level down instead of contending for the same property.
   */
  rotation: number;
}

export interface ScatterPoint {
  /** % of stage width. */
  x: number;
  /** % of stage height. */
  y: number;
}

export interface ScatterChoreography {
  /** Unique view-timeline name. Must start with '--'. */
  timelineName: string;
  /** Section root selector. Must start with '.'. */
  containerSelector: string;
  /**
   * The shared point (in stage %) every photo's rendered center
   * coincides with at scroll start — the "clustered together" look.
   */
  clusterCenter: ScatterPoint;
  /** CSS animation-range for every photo's translate animation, on the shared view-timeline. */
  primaryRange: string;
  /** CSS timing function. Defaults to 'linear' (scroll-locked rate, matching photo-split-reveal). */
  easing?: string;
  /** Exactly 5 photos — see registerSection's 'requiredProps' for why this count is fixed (Max: "there should be 5 pictures"). */
  photos: ScatterPhotoRest[];
}

export const SCATTER_REVEAL_PHOTO_COUNT = 5;

/**
 * Target width/height ratio every shipped photo is built to. 500/617 is the
 * exact `aspect-ratio` the product-grid section's photos use (the
 * `.ocms-feature__card` rule in feature-sections.ts), so the two sections
 * show photos in the same shape. The exact fraction, not a rounded decimal,
 * keeps it traceable to that rule.
 */
export const SCATTER_REVEAL_PHOTO_ASPECT_RATIO = 500 / 617;

/**
 * Real pixel margin around the whole photo composition, applied as
 * actual CSS padding on the stage container (custom-sections.ts) —
 * NOT baked into the percentage-based photo coordinates below.
 * 2026-09-19, Max: "That's not the right margin. use the same margin
 * as we have for the eyebrow in the previous section." An earlier
 * revision tried to express "margin" as a percentage inset on the
 * photo coordinate space itself (compressing every photo into
 * [2,98]) — the wrong mechanism AND an invented value. 36 is the
 * exact `margin: 0 36px` value already used by client-story
 * (feature-sections.ts, ".ocms-client-story__inner" — the section
 * immediately before this one, "reviews"/testimonials, which is what
 * positions its own eyebrow), reused directly rather than guessed.
 * Because this is a real CSS px margin, not a percentage, the photo
 * coordinates below are back to the full [0,100] stage-relative
 * range — see custom-sections.ts's own ".ocms-scatter__stage" /
 * "__stage-inner" split for how the real padding is applied without
 * disturbing that percentage math (percentages for an absolutely
 * positioned child resolve against its containing block's PADDING
 * box, so padding on the same element the child is positioned
 * relative to does not inset it — a real inset needs the padding on
 * an OUTER box and the percentage math on an INNER one).
 */
export const SCATTER_REVEAL_STAGE_MARGIN_PX = 36;

/**
 * Total section height, in vh, once again taller than one viewport —
 * 2026-09-20, Max: "let's make each step appear on scroll by itself
 * and then reveal the second step," explicitly choosing the
 * "scroll-scrubbed, section gets taller again" option when asked
 * directly (a real height increase was the ONLY way to get a genuine
 * scroll-scrubbed per-step reveal — this partially, deliberately
 * reverses the "no hold up" fix from 2026-09-19, which is why it was
 * asked about explicitly rather than just done). Sticky-pinned again
 * (custom-sections.ts's own ".sticky" element, re-added) for the same
 * reason photo-split-reveal uses one: without a pin, a taller section
 * would just scroll normally past, giving the step reveals no more
 * effective scroll-room than a single viewport.
 *
 * The "dwell" — real, pinned scroll distance once the viewport is
 * fully covered — is (this value − 100vh) = 150vh. Per the CSS
 * Scroll-Driven Animations spec, that is exactly the length of the
 * `contain` named range for a subject taller than the viewport, which
 * is why the per-step reveal ranges (computed per actual item count
 * in custom-sections.ts's own renderScatterReveal, since `items` is a
 * free-form CMS array, not a fixed count like the 5 photos) are
 * expressed as `contain X% contain Y%` on the SAME shared
 * `--scatter-reveal` timeline the photos already use — not a new,
 * second timeline. The LAST step's reveal window is deliberately
 * placed to END at contain 100% (not paused-then-dwelling like the
 * earlier steps) — its own read time comes from a HOLD before that
 * final reveal, not after it, so the pin releases the instant the
 * last step finishes appearing, with no idle dead-scroll left over —
 * honoring the spirit of the "no hold up" fix as closely as possible
 * while still giving this genuinely new requirement real scroll room.
 * Photo scatter itself is UNCHANGED (still `entry 0% entry 100%`,
 * completing right as the pin engages — entry's own length caps at
 * one viewport regardless of total section height, so it was never
 * affected by this section growing taller again).
 */
export const SCATTER_REVEAL_SECTION_HEIGHT_VH = 250;

export const SCATTER_REVEAL_CHOREOGRAPHY: ScatterChoreography = {
  timelineName: '--scatter-reveal',
  containerSelector: '.ocms-scatter',
  // The cluster/"sprout" point is anchored on item-4, and pulled even
  // TIGHTER onto it in this pass (2026-09-19, Max: "I want it more
  // sprouting from #4") — y is EXACTLY item-4's own rest center y
  // (56), and x (70.5) is now only 2 units from item-4's own rest
  // center x (72.5), versus a 4.5-unit gap in the prior revision.
  // item-4 is the one near-stationary photo (an even smaller
  // translate now than before), everything else visibly emerges
  // outward from near it. A direct, structural consequence unchanged
  // from the prior revision: item-4 is the ONLY purely-horizontal
  // mover (dy=0 by construction) — the "some horizontal, some
  // diagonal" split from the original request is 1-vs-4, not the
  // earlier 2-vs-3 pairing.
  clusterCenter: { x: 70.5, y: 56 },
  primaryRange: 'entry 0% entry 100%',
  easing: 'linear',
  // item-1/item-2/item-3/item-4 are UNCHANGED from the prior revision
  // (the margin fix above is a real CSS padding change, not a
  // coordinate change — see SCATTER_REVEAL_STAGE_MARGIN_PX's own doc
  // comment). item-5 moved substantially further down per Max's own
  // explicit request in that same message ("#5 moving farther
  // downard") — top 44 → 54, with its own size trimmed slightly
  // (44x54 → 37x46, keeping the shared aspect ratio) so its rest box
  // still clears the stage's own bottom edge (bottom=100 exactly) at
  // its new, lower position. Aspect ratio still targets
  // SCATTER_REVEAL_PHOTO_ASPECT_RATIO throughout.
  // Disclosed, not silently absorbed: item-5 moving further down and
  // away from the item-1/item-2 cluster is a genuine, expected trade-
  // off against overlap — the two together can't both increase at
  // once. Only 4 of the 10 possible pairs now overlap at rest (was 6
  // before this pass) — see the overlap test's own updated comment.
  photos: [
    // Top, portrait (34x42, ratio ~0.810). Diagonal. Overlaps item-3 (bottom-left corner).
    { id: 'item-1', top: 10, left: 0, width: 34, height: 42, rotation: 0 },
    // Top-right, portrait (42x52, ratio ~0.808) — the highest-finishing photo, deliberately above item-1. Diagonal. Overlaps item-4 (bottom edge).
    { id: 'item-2', top: 0, left: 40, width: 42, height: 52, rotation: 0 },
    // Mid-left, portrait (32x40, ratio ~0.80) — a genuinely different rest height from item-4 (center y 70 vs. 56). Diagonal (not paired with item-4 as a horizontal mover). Overlaps item-1 (bottom-left corner) and item-5 (bottom-left corner).
    { id: 'item-3', top: 50, left: 0, width: 32, height: 40, rotation: 0 },
    // Mid-right, portrait (41x50, ratio ~0.82) — the cluster/"sprout" point (see clusterCenter's own comment above): near-stationary, an even smaller translate than the prior revision. The ONLY purely-horizontal mover (rest center y, 56, exactly equals clusterCenter.y). Overlaps item-2 (bottom-right corner) and item-5 (top-left corner).
    { id: 'item-4', top: 31, left: 52, width: 41, height: 50, rotation: 0 },
    // Bottom-center, portrait (37x46, ratio ~0.804) — moved substantially further down (top 44 → 54) and trimmed slightly smaller so its rest box still clears the stage's own bottom edge at that lower position. Diagonal, and travels the LONGEST distance from the cluster point of any photo. Overlaps item-3 and item-4.
    { id: 'item-5', top: 54, left: 18, width: 37, height: 46, rotation: 0 },
  ],
};

export interface ScatterStartGeometry {
  /** translate() x value (% of the PHOTO's own width) this photo starts at. */
  translateXPercent: number;
  /** translate() y value (% of the PHOTO's own height) this photo starts at. */
  translateYPercent: number;
}

/**
 * Derives the scroll-start `transform: translate(x%, y%)` value for a
 * single photo — the value that places its rendered CENTER at
 * `clusterCenter`, expressed as a percentage of the photo's OWN box
 * (the unit CSS `translate(%, %)` itself uses), not the stage's.
 *
 * restCenter = (photo.left + photo.width/2, photo.top + photo.height/2)
 * dStage = clusterCenter - restCenter   (in stage %)
 * translatePercent = (dStage / photo.own-dimension) * 100
 */
export function computeScatterStartGeometry(
  photo: ScatterPhotoRest,
  clusterCenter: ScatterPoint,
): ScatterStartGeometry {
  if (!(photo.width > 0 && photo.height > 0)) {
    throw new Error(`photo "${photo.id}" must have positive width/height, got ${photo.width}x${photo.height}`);
  }
  const restCenterX = photo.left + photo.width / 2;
  const restCenterY = photo.top + photo.height / 2;
  const dxStage = clusterCenter.x - restCenterX;
  const dyStage = clusterCenter.y - restCenterY;
  return {
    translateXPercent: (dxStage / photo.width) * 100,
    translateYPercent: (dyStage / photo.height) * 100,
  };
}
