// ===========================================
// ENTRANCE ANIMATION — resolver (Task #102)
// ===========================================
// A per-section-variation "look" property (docs/CMS_VARIATIONS_DESIGN.md)
// distinct from the pre-existing `theme.effects.scrollReveal` flag: that
// flag is all-or-nothing across the WHOLE theme via the `.ocms-reveal`
// class (critical-css.ts), which only adds an inert class; this is
// opt-in PER variation, following the same real, working CSS-only pattern
// `.ocms-slide-left`/`.ocms-slide-right`/`.ocms-scale-in` already use
// (critical-css.ts — `animation-timeline: view()`, no JS). Both mechanisms
// are additive and independent; this file does not touch `scrollReveal`.
//
// ALWAYS RETURNS A REAL CLASS, NEVER EMPTY STRING: 'none' (explicit,
// absent, or an invalid value) resolves to its own `ocms-anim-none`
// marker rather than silently omitting a class. Unlike direction/layout
// enums elsewhere in this codebase (which always have SOME real value —
// there is no "no direction"), an entrance animation genuinely has an
// "off" state, and making it a real, observable class is what lets
// apps/web's LOOK_FIELD_OPTIONS cross-check test
// (look-field-options.test.ts) verify "off" the same positive way it
// verifies every other curated option, instead of needing a second,
// negative-assertion code path just for this one field.
//
// FAIL-SAFE, NOT VALIDATE-AND-THROW: `props` is an opaque JSON blob
// (CmsSectionPreset.props) with no runtime schema (packages/ordinatio-cms
// has no per-section Zod validation today — confirmed via the 2026-08-08
// scoping investigation). An invalid/missing/malformed `animation` value
// must never crash a page render; it must render as if 'none' were set.
// Real validation belongs at the WRITE boundary (the editor UI's dropdown
// only ever writes one of ENTRANCE_ANIMATION_VALUES), not here.
// ===========================================
// USED BY: every registered section's render function (Task #102 shipped the
// 3 pilots — hero.ts's hero-split, cta.ts's cta-centered, faq.ts's
// faq-accordion; Task #103 rolled the same call out to the other 58)
// ===========================================

/** The exact, ordered set of values the editor dropdown may write. 'none' is
 *  first — it is the documented, actual default when the field is unset. */
export const ENTRANCE_ANIMATION_VALUES = ['none', 'fade-up', 'fade-in', 'slide-left', 'slide-right'] as const;

// Not exported — nothing outside this file needs the type itself, only the
// two functions below and the runtime ENTRANCE_ANIMATION_VALUES array
// (this package's own no-unreferenced-exports pin test, automation.test.ts,
// caught this as dead API surface when it WAS exported).
type EntranceAnimationValue = typeof ENTRANCE_ANIMATION_VALUES[number];

const ANIMATION_CLASS_MAP: Record<EntranceAnimationValue, string> = {
  none: 'ocms-anim-none',
  'fade-up': 'ocms-fade-up',
  'fade-in': 'ocms-fade-in',
  'slide-left': 'ocms-slide-left',
  'slide-right': 'ocms-slide-right',
};

function resolveAnimationValue(props: Record<string, unknown> | null | undefined): EntranceAnimationValue {
  const value = props?.animation;
  return typeof value === 'string' && (ENTRANCE_ANIMATION_VALUES as readonly string[]).includes(value)
    ? (value as EntranceAnimationValue)
    : 'none';
}

/**
 * Resolves a section's `props.animation` to the CSS class that reflects it,
 * space-prefixed so callers can interpolate it directly after an existing
 * class attribute value (matching the exact `${reveal}` interpolation
 * pattern hero.ts/cta.ts/faq.ts already use for `theme.effects.scrollReveal`).
 * Always returns a real class — 'none', absent, or any value outside
 * ENTRANCE_ANIMATION_VALUES all resolve to the same `ocms-anim-none` marker.
 *
 * COEXISTS WITH `theme.effects.scrollReveal` ON THE SAME ELEMENT, verified
 * deliberately, not assumed: `DEFAULT_THEME.effects.scrollReveal` is `true`
 * (theme.ts), so every pilot section also applies the pre-existing
 * `.ocms-reveal` class by default. An earlier version of this function
 * suppressed `.ocms-reveal` whenever a real animation was set, reasoning
 * that its static `opacity: 1` (critical-css.ts) would silently cancel the
 * animation via cascade source order. A real-browser Playwright run
 * (reverting that suppression and re-testing) disproved this: an ACTIVE CSS
 * Animation overrides a same-property static author declaration regardless
 * of selector specificity or source order (the Animations cascade origin
 * sits above normal-priority author rules per the CSS Cascade spec) — the
 * animation genuinely wins either way. The suppression logic was removed as
 * unearned complexity for a bug that doesn't reproduce; both classes are
 * simply interpolated side by side by the callers.
 */
export function resolveAnimationClass(props: Record<string, unknown> | null | undefined): string {
  return ` ${ANIMATION_CLASS_MAP[resolveAnimationValue(props)]}`;
}
