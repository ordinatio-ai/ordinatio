// ===========================================
// PRODUCT-GRID — typed layout spec (source of truth)
// ===========================================
// Single source of truth for card positions, parallax direction,
// and amplitude. CSS is generated from this (see ./css.ts).
// Constraints are enforced by ./constraints.ts, which runs as
// a vitest test — a broken change fails the test suite with
// a specific pair + deficit message.
// ===========================================

export type ParallaxDirection = 'static' | 'up' | 'down';

/**
 * The viewport width (px) this layout's cards were browser-measured at
 * (getBoundingClientRect, real rendered page — see each card's
 * `neutralTop`/`neutralBottom` doc comment). `marginTop`/`amplitude` are
 * authored in vw (2026-09-16 — Max: "sometimes based on pixels and
 * sometimes based on vh or vw... make everything consistent"; vw chosen
 * because this whole grid's sizing is width-driven: 24 columns of `1fr`,
 * and each card's height is itself DERIVED from its width via
 * `aspect-ratio: 500/617` — a vh-based offset would decouple from that
 * scaling and drift at different aspect ratios). `neutralTop`/
 * `neutralBottom` stay in real px, since they're captured measurements,
 * not authored styling — the constraint validator converts vw values
 * back to px AT THIS WIDTH before comparing against them, since that's
 * the viewport the measurement was actually taken at.
 */
export const MEASUREMENT_VIEWPORT_WIDTH = 1470;

export interface ProductGridCard {
  /** CSS grid-column value, e.g. "7 / 14" (line-based, 1-indexed). */
  column: string;
  /** CSS margin-top in vw (can be negative for overlap). */
  marginTop: number;
  /** Parallax behavior during scroll. */
  parallax: ParallaxDirection;
  /**
   * Per-card amplitude override, in vw — lets one card scroll at a
   * different speed than the rest (2026-09-16, Max: "have it be a
   * different speed than Polos"). Falls back to the layout's shared
   * `amplitude` when unset. Ignored for 'static' cards.
   */
  amplitude?: number;
  /**
   * Card's neutral (no-scroll) top position, measured from the grid's
   * own origin, in REAL PX — captured at `MEASUREMENT_VIEWPORT_WIDTH`,
   * not authored, and not the same unit as `marginTop`/`amplitude`
   * above. Required for the constraint validator — this can't be
   * derived analytically from grid + margin alone because CSS grid
   * auto-placement depends on the browser.
   *
   * Source of truth: the browser. Keep in sync by running the e2e
   * measurement test (apps/web/e2e-tests/product-grid-layout.spec.ts)
   * when you change `column` or `marginTop`.
   */
  neutralTop: number;
  /** Card's neutral bottom position (top + rendered height), same real-px caveat as neutralTop. */
  neutralBottom: number;
}

export interface ProductGridLayout {
  /**
   * Default single-side parallax amplitude in vw, for any card that
   * doesn't set its own `amplitude`. Cards translate between `+amplitude`
   * and `-amplitude` as they cross the viewport. Total motion range =
   * 2 * amplitude.
   */
  amplitude: number;
  cards: ProductGridCard[];
}

export const PRODUCT_GRID_LAYOUT: ProductGridLayout = {
  // TITLE/POSITION NOTE (2026-09-18, Max: "i don't like that pocket
  // squares is the last thing people see. I want that to be shoes. can
  // you swap just titles of these cards? that should be good enough
  // since they're not linked to anything yet.") — Card5's (this file's
  // slot 5, column 20/25) real CMS content title is now "Pocket
  // Squares", and Card12's (this file's slot 12, column 17/23) real
  // title is now "Custom Shoes". This was a CONTENT-only change (the
  // CmsViewSlot's `dataSource.config.items` title strings, swapped via
  // direct SQL — not a layout.ts change), deliberately NOT a full
  // position swap: geometry, parallax, and every "Custom Shoes"/"Pocket
  // Squares" mention in this file's comments below still refer to the
  // ORIGINAL card identity (by slot position, not by the word that now
  // labels it) — read comments accordingly, they were not rewritten.
  //
  // 5.442vw ≈ 80px at MEASUREMENT_VIEWPORT_WIDTH (1470px) — converted
  // 2026-09-16 from a raw px value (see this file's top-level doc comment).
  amplitude: 5.442,
  // marginTop values tightened 2026-09-16 (Max: "more condensed... I don't
  // mind if they overlap a little") — deliberately reduced below what
  // ./constraints.ts's validateLayout() would require for a guaranteed
  // zero-overlap parallax scroll. neutralTop/neutralBottom below are REAL,
  // re-measured against the live rendered page after this change (not
  // analytically derived from the old values — margin changes shift a
  // card's own grid-flow row in ways that aren't simply additive).
  // All marginTop/amplitude values converted px → vw 2026-09-16 (at
  // MEASUREMENT_VIEWPORT_WIDTH = 1470px) for unit consistency — see this
  // file's top-level doc comment. neutralTop/neutralBottom are untouched
  // (real px measurements, not authored styling).
  //
  // PER-CARD COMMENT POLICY (2026-09-18, WorldClass review — condensed
  // from ~465 lines of chained "moved up 30%... then 10%... then 30%
  // more" instruction-by-instruction history down to this form): each
  // card below carries at most a short note on any ACTIVE, non-obvious
  // constraint the current value encodes (something a future edit could
  // silently break without knowing it was ever deliberate) — not a full
  // derivation trail. The complete session-by-session history — every
  // one of Max's live instructions and the arithmetic computed from
  // each — is preserved verbatim in this file's own git history
  // (`git log -p -- <this file>`); nothing was lost, only moved out of
  // the source of truth a future editor has to read past to find the
  // current value.
  cards: [
    // Custom Chairs. ACTIVE constraint: the __content block (description
    // + CTA, position:absolute) overlaps this card's grid slot from
    // y164-353 (1470px reference) — marginTop must stay clear enough of
    // that range to keep the description text legible against the
    // photo (the CTA itself is protected separately, see
    // feature-sections.ts's __content z-index comment).
    { column: '7 / 14',  marginTop: 0,       parallax: 'static', neutralTop: 72,   neutralBottom: 560  },
    // Sport Coats. ACTIVE: deliberately overlaps Custom Chairs (Card1,
    // Card1↔Card2 in ACCEPTED_VIOLATIONS below) and Custom Shirts
    // (Card2↔Card3) — Max wanted this card prominent and overlapping as
    // the user scrolls, not a bug. Column (1/9) is clamped at the
    // grid's left edge, not the full leftward shift once requested.
    { column: '1 / 9',  marginTop: -16.12305, parallax: 'up',     neutralTop: 322,  neutralBottom: 883  },
    // Custom Shirts.
    { column: '6 / 11',  marginTop: -2.43,   parallax: 'down',   neutralTop: 847,  neutralBottom: 1189 },
    // Custom Tuxedos. ACTIVE constraint: this card was previously wide/
    // tall enough to cover the __content block's real CTA click area
    // (x954-1225/y164-353, 1470px reference) — column is deliberately
    // 10/17 (not further right/wider) to keep clear of that area. Also
    // deliberately overlaps Custom Chairs (Card1↔Card4) and Polos
    // (Card4↔Card9, "end of animation" crossing) — both accepted.
    { column: '10 / 17', marginTop: -40.06791, parallax: 'static', neutralTop: 600,  neutralBottom: 1087  },
    // Custom Shoes. ACTIVE: column 20/25 is deliberately flush with the
    // grid's right edge. amplitude 20 (vs. the 5.442 default and
    // Trousers' 10.204) is a deliberate 3rd, visibly-distinct scroll
    // speed — not an arbitrary override.
    { column: '20 / 25',  marginTop: -16.65034,    parallax: 'up',     amplitude: 20, neutralTop: 944, neutralBottom: 1286 },
    // Trousers. ACTIVE: amplitude 10.204 (vs. the 5.442 default) is a
    // deliberate different scroll speed than Polos. marginTop is tuned
    // so this card's top sits just above Custom Tuxedos' top at rest —
    // a vertical reading-order choice, not a collision-avoidance one
    // (they share no columns).
    { column: '20 / 24', parallax: 'up',     amplitude: 10.204, marginTop: -48.68235, neutralTop: 570,  neutralBottom: 839 },
    // Jeans. IMPORTANT, non-obvious grid behavior: this card's OWN
    // marginTop has ZERO effect on its gap to Sweaters (Card8) — CSS
    // Grid's auto-placement locks them together, so pushing Jeans down
    // drags Sweaters (and every later card) down by the identical
    // amount, leaving the Jeans-Sweaters gap unchanged (confirmed live
    // by doubling the push and re-measuring). Sweaters' OWN position is
    // the real lever for that gap (see Card8 below) — don't try to
    // close Card7↔Card8 by moving this card. amplitude 9 (vs. 5.442
    // default) is deliberately different from Sweaters' speed.
    { column: '1 / 5', marginTop: 18.95465, parallax: 'down', amplitude: 9, neutralTop: 1564, neutralBottom: 1833 },
    // Sweaters. ACTIVE: this card's own position is the real lever for
    // the deliberate Jeans↔Sweaters overlap (Card7↔Card8, see Card7's
    // comment above) — moving Jeans does not affect that gap. Also
    // deliberately overlaps Custom Shirts (Card3↔Card8).
    { column: '2 / 8',   marginTop: -45.17666, parallax: 'down',   neutralTop: 1169, neutralBottom: 1584 },
    // Polos. ACTIVE: part of a deliberate "overlap-blend" design pass
    // (Max: "i want all cards to be overlapping at some point in their
    // animation... make it a blend of all three [initial/middle/end
    // crossing types]") — pushed to overlap Custom Tuxedos (Card4↔Card9)
    // and Ties (Card9↔Card11), both accepted, not bugs.
    { column: '15 / 21', marginTop: -60.31728, parallax: 'up',     neutralTop: 947,  neutralBottom: 1361 },
    // Overcoats. ACTIVE: deliberately overlaps Ties (Card10↔Card11, see
    // Card11's comment below for why).
    { column: '9 / 14',  marginTop: -27.14951, parallax: 'static', neutralTop: 1434, neutralBottom: 1776 },
    // Ties. ACTIVE: column 13/18 is a deliberate choice — Max asked for
    // "12.5% of it overlapping" with Overcoats (9/14) horizontally; 12.5%
    // of this card's own 5-column width = 0.625, rounded to the nearest
    // whole column (1), landing column 13 as the single shared column
    // (Card10↔Card11). Also deliberately overlaps Polos (Card9↔Card11)
    // and Pocket Squares (Card11↔Card12).
    { column: '13 / 18',   marginTop: -31.03874, parallax: 'down',   neutralTop: 1377, neutralBottom: 1719 },
    // Pocket Squares. ACTIVE: deliberately moved to overlap its
    // immediate predecessor, Ties (Card11), since its original column
    // shared no columns with any vertically-nearby card. Opposite
    // parallax directions (Ties 'down', this card 'up') make this an
    // "end of animation" crossing (Card11↔Card12 in ACCEPTED_VIOLATIONS
    // below), not a rest-state overlap.
    { column: '17 / 23',   marginTop: -12.56438, parallax: 'up',     neutralTop: 1649, neutralBottom: 2063 },
  ],
};
