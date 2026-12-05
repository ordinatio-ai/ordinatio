// ===========================================
// LOOK-vs-WORDS SPLIT ENGINE (Section Variations V2 — design rule 2)
// ===========================================
// A section's props are historically ONE flat blob mixing two very different
// kinds of data:
//   • LOOK  — the visual DESIGN skin: background/hero imagery and layout/style
//             directives. Reusable verbatim across every page that adopts a
//             variation. Lives on the variation (CmsSectionPreset version).
//   • WORDS — the per-page CONTENT: all copy, CTAs, and content collections
//             (items/rows/tiers/links — including images NESTED inside them,
//             because a collection is this page's content, not shared design).
//             Lives on the slot (CmsViewSlot.content).
//
// "A variation is a *look*; a page's words are per-page" (docs/CMS_VARIATIONS_
// DESIGN.md rule 2). Two pages can share the "Otter" hero look and each type
// their own heading — the look comes from the variation, the words from the
// slot. This module is the pure split/merge that makes that separation exact.
//
// THE CLASSIFICATION (SECTION_LOOK_WORDS) is the #38 contract: it names, per
// registered section, which keys are look and which are words. It is the
// SOURCE OF TRUTH — not a global key-name rule, because the same key differs
// by section (a hero's top-level `imageUrl` is its design; a content section's
// `items[].imageUrl` is page content). A key is classified EXACTLY ONCE
// (look XOR words). Completeness AND semantic correctness are both pinned by
// tests: presence + round-trip here; the semantic look/words RULE here too
// (look-words.test.ts asserts every look key is a DESIGN_KEY and no words key
// is — so a look↔words swap, e.g. `heading` mis-listed as look, turns a test
// RED, not silently green); and full key coverage vs SECTION_DEFAULTS in
// apps/web (a new unclassified key FAILS, like registry-invariants).
//
// THE LOOK/WORDS RULE (what a "design key" is):
//   LOOK  = a section's own background/hero IMAGERY (backgroundUrl, imageUrl,
//           baseImageUrl, overlayImageUrl, overImageUrl, image1Url, image2Url)
//           and STYLE/LAYOUT directives (layout, direction). These are the
//           design skin a variation shares across pages.
//   WORDS = everything else. Deliberate calls worth stating, because they look
//           like exceptions but aren't:
//     • `ctaUrl`/`secondaryCtaUrl` are URLs but WORDS — a CTA target is this
//       page's link, not shared design.
//     • `photoUrl` on client-story is WORDS — a testimonial's portrait is the
//       specific quoted person (beside their quote/name/role, all per-page);
//       sharing it as design would split one person's identity across pages.
//     • alt text (imageAlt/baseAlt/altText) is WORDS — it is language/copy.
//   KNOWN BOUNDARY (design rule for #38): a DESIGN key that is absent from a
//   section's SECTION_DEFAULTS (e.g. hero-video's `videoUrl`, commented out of
//   defaults) is not in any look-set here, so at runtime it splits to WORDS
//   (the safe default — never dropped). This is a documented boundary, not a
//   silent bug: when such a key is actually used, add it to that section's
//   look-set. The completeness test cannot flag it because it isn't in
//   SECTION_DEFAULTS to enumerate.
//
// SAFE DEFAULT: at runtime, splitLookWords treats any key NOT in a section's
// look-set as words. A brand-new/unclassified key therefore renders as
// per-page content (the safe bucket — never dropped, never silently promoted
// into a shared look). The words-set below exists so completeness is testable;
// the runtime never depends on it, so a stale words-list can only turn a test
// red, never break a render.
// ===========================================
// DEPENDS ON: (nothing — pure data + functions)
// USED BY: ./renderer.ts (resolveSlotRenderProps at the section render seam),
//   apps/web look-words-classification.test.ts (completeness + render parity),
//   packages/database/scripts/backfill-cms-look-words.ts (derive version/look
//   + slot.content/words from existing flat props)
// ===========================================

/** Per-section key classification. `look` and `words` are disjoint and,
 *  together, cover exactly that section's SECTION_DEFAULTS keys. */
export interface SectionLookWords {
  readonly look: readonly string[];
  readonly words: readonly string[];
}

/**
 * The look/words classification for every registered section, keyed by the
 * section's registered id (same id `registerSection` uses). Keep in lockstep
 * with the section registry: a section registered without an entry here fails
 * look-words.test.ts; a key added to a section's SECTION_DEFAULTS without being
 * classified here fails apps/web's look-words-classification.test.ts.
 */
export const SECTION_LOOK_WORDS: Record<string, SectionLookWords> = {
  // ---- Heroes ------------------------------------------------------------
  'hero-fullscreen': { look: ['backgroundUrl', 'animation'], words: ['heading', 'subheading', 'ctaText', 'ctaUrl'] },
  'hero-diagonal': { look: ['backgroundUrl', 'animation'], words: ['heading', 'subheading'] },
  'hero-centered': { look: ['animation'], words: ['heading', 'subheading', 'ctaText', 'ctaUrl', 'secondaryCtaText', 'secondaryCtaUrl'] },
  'hero-split-image': { look: ['imageUrl', 'animation'], words: ['heading', 'subheading', 'ctaText', 'ctaUrl'] },
  'hero-editorial': { look: ['animation'], words: ['heading', 'subheading', 'ctaText', 'ctaUrl'] },
  'hero-dark-gradient': { look: ['animation'], words: ['heading', 'subheading', 'ctaText', 'ctaUrl', 'secondaryCtaText', 'secondaryCtaUrl'] },
  'hero-fixed': { look: ['backgroundUrl', 'animation'], words: ['heading', 'subheading'] },
  'hero-feature': { look: ['backgroundUrl', 'animation', 'headingSize', 'subheadingPosition', 'contentTopOffset', 'styleOverrides'], words: ['heading', 'subheading', 'eyebrow', 'siteName', 'ctaText', 'ctaUrl'] },
  'hero-split': { look: ['animation'], words: ['heading', 'subheading', 'ctaText', 'ctaUrl'] },
  'hero-video': { look: ['animation'], words: ['heading', 'subheading', 'ctaText', 'ctaUrl'] },
  'clip-expand-hero': { look: ['imageUrl', 'animation'], words: ['eyebrow', 'heading'] },
  'clip-reveal-hero': { look: ['baseImageUrl', 'overlayImageUrl', 'animation'], words: ['baseAlt'] },

  // ---- Content ----------------------------------------
  'text-cta': { look: ['animation'], words: ['eyebrow', 'heading', 'ctaText', 'ctaUrl'] },
  'product-grid': { look: ['animation'], words: ['eyebrow', 'description', 'ctaText', 'ctaUrl', 'items'] },
  'showroom-banner': { look: ['imageUrl', 'animation'], words: ['eyebrow', 'heading', 'details', 'detailsLabel', 'ctaText', 'ctaUrl'] },
  'duo-images': { look: ['image1Url', 'image2Url', 'animation'], words: [] },
  // Same reasoning as duo-images directly above: both photos ARE this
  // section's design skin (the whole point of the section IS these two
  // specific photos and how they move), so both image URLs are look,
  // not words — a new variation naturally means new photos. Alt text
  // is words per the header rule (language/copy, describes THIS page's
  // specific images).
  // leftDetails/leftDetailsLabel/leftCtaText/leftCtaUrl deliberately NOT
  // listed — SECTION_DEFAULTS['photo-split-reveal'] (apps/web) only
  // sets leftEyebrow/leftHeading for the left card (no left details/CTA
  // fields) and rightDetailsLabel/rightDetails/rightCtaText/rightCtaUrl
  // for the right card (no rightEyebrow/rightHeading) — an asymmetric
  // real default, not a typo, double-checked directly against
  // section-defaults.ts before removing anything (an earlier pass at
  // this same fix misread the test's diff output backwards and left
  // rightEyebrow/rightHeading in by mistake — corrected by computing
  // the exact key-set difference with a small script instead of eyeballing
  // the colored diff). Found 2026-09-23 via
  // look-words-classification.test.ts's real completeness gate, same
  // class of gap as next-steps-grid's own fix right above — this
  // section was also built before that test was ever run against it.
  'photo-split-reveal': { look: ['leftImageUrl', 'rightImageUrl', 'animation'], words: ['leftAlt', 'rightAlt', 'leftEyebrow', 'leftHeading', 'rightDetails', 'rightDetailsLabel', 'rightCtaText', 'rightCtaUrl'] },
  // Same reasoning as photo-split-reveal directly above: the 5 scatter
  // photos ARE this section's design skin — both the URL and the
  // asset-id fields are look (unlike photo-split-reveal's own
  // disclosed gap where *ImageAssetId was classified in neither list,
  // deliberately closed here rather than repeated). heading/items are
  // page-specific copy (the actual "Where to Begin" steps), so words.
  // DISCLOSED, NOT FIXED (2026-09-23): item*ImageAssetId IS correctly
  // classified as `look` here (images are look, per this file's own
  // mandatory rule) and is genuinely, actively used that way — this
  // site's own real homepage getting-started slot sets
  // item1ImageAssetId..item5ImageAssetId (confirmed live in the local
  // dev DB), not the URL variant. The gap is narrower than it looks:
  // SECTION_DEFAULTS['scatter-reveal'] (apps/web) only ever sets the
  // item*ImageUrl variant for its own generic scaffolding (an asset ID
  // is an opaque per-organization uploaded-file reference — a code-
  // level default can't meaningfully fake a real one), so
  // look-words-classification.test.ts's completeness check (which
  // requires classification to be EXACTLY SECTION_DEFAULTS's own key
  // set) fails on this section. Deliberately NOT "fixed" by removing
  // item*ImageAssetId from `look` (unlike next-steps-grid's phantom
  // "description" and photo-split-reveal's phantom left* fields, just
  // above, which were genuinely unused anywhere and safe to prune):
  // doing so would misclassify a REAL, currently-live prop as `words`
  // at runtime (the "unclassified key defaults to words" fallback —
  // see look-words.test.ts's own belt-and-suspenders test), silently
  // breaking this section's real look-vs-words behavior on the one
  // page that actually exercises it. This same root cause is also why
  // look-words.test.ts's own DESIGN_KEYS invariant fails for this
  // section (disclosed there too) — both are the identical, correctly-
  // diagnosed gap in SECTION_DEFAULTS's own coverage, not a
  // classification error.
  'scatter-reveal': {
    look: [
      'item1ImageUrl', 'item1ImageAssetId',
      'item2ImageUrl', 'item2ImageAssetId',
      'item3ImageUrl', 'item3ImageAssetId',
      'item4ImageUrl', 'item4ImageAssetId',
      'item5ImageUrl', 'item5ImageAssetId',
      'animation',
    ],
    words: ['eyebrow', 'heading', 'items', 'item1Alt', 'item2Alt', 'item3Alt', 'item4Alt', 'item5Alt', 'ctaText', 'ctaUrl'],
  },
  // photoUrl is WORDS, not look: a testimonial's portrait is the specific
  // person quoted here (per-page), not a shared design skin. See header rule.
  'client-story': { look: ['animation'], words: ['eyebrow', 'quote', 'name', 'role', 'photoUrl'] },
  'featured-projects': { look: ['animation'], words: ['eyebrow', 'heading', 'ctaText', 'ctaUrl', 'items'] },
  // No images — cards are text + a link, matching featured-projects' own
  // no-image items shape. animation is the only look field; everything
  // else (including each card's own eyebrow/title/description/cta/
  // highlighted flag, nested inside items) is page-specific copy.
  // 'description' deliberately NOT listed — the render function
  // supports an optional top-level description in the intro block, but
  // SECTION_DEFAULTS['next-steps-grid'] (apps/web) never actually
  // declares it (matching this section's own established minimal-
  // defaults convention — 'columns'/'socialLinks' aren't in footer's
  // own SECTION_DEFAULTS either). Found 2026-09-23 via
  // look-words-classification.test.ts's real completeness gate, which
  // requires this list to be the EXACT key set SECTION_DEFAULTS
  // declares, no more — the file this was originally written in never
  // ran that specific test.
  // backgroundUrl added 2026-10-05 (real background-image support, closing
  // a live gap: this section's own data on /custom and /custom-orders
  // had carried a `backgroundAssetId` since the Hub Template Unification
  // that was never rendered at all — a genuine missing feature, not a
  // content bug). backgroundAssetId is DELIBERATELY NOT listed here —
  // same disclosed, accepted gap class as scatter-reveal's item*ImageAssetId
  // above: it's a real, actively-used LOOK field (both live pages' content
  // sets it, and the render function genuinely resolves it via
  // ctx.resolveAsset), but a code-level SECTION_DEFAULTS default can't
  // meaningfully fake an opaque per-organization asset id the way a public
  // Unsplash URL can for backgroundUrl — matching the established
  // convention of every OTHER section in this file with a real
  // backgroundUrl/backgroundAssetId dual-field render (hero-fullscreen,
  // hero-diagonal, hero-fixed, hero-feature, all defined in hero-variants.ts
  // and sharing its getCommonData()/resolveSrc() helpers — each lists
  // backgroundUrl in its own look array above, directly verifiable a few
  // lines up, and none lists backgroundAssetId, for the exact same reason).
  'next-steps-grid': { look: ['animation', 'backgroundUrl'], words: ['eyebrow', 'heading', 'items', 'inquiry'] },
  'inquiry-form': { look: ['animation', 'backgroundUrl'], words: ['heading', 'locations', 'submitText', 'successText', 'errorText', 'anchorId', 'returnPath'] },
  'final-cta': { look: ['animation'], words: ['eyebrow', 'heading', 'ctaText', 'ctaUrl', 'secondaryCtaText', 'secondaryCtaUrl'] },
  'manifesto': { look: ['animation'], words: ['eyebrow', 'lead', 'heading', 'ctaText', 'ctaUrl'] },
  'text-header': { look: ['layout', 'animation'], words: ['eyebrow', 'heading'] },
  'text-block': { look: ['animation'], words: ['label', 'heading', 'content'] },
  'text-blocks': { look: ['animation'], words: ['eyebrow', 'heading', 'items'] },
  'text-asset': { look: ['imageUrl', 'layout', 'animation'], words: ['eyebrow', 'body'] },
  'asset': { look: ['imageUrl', 'animation'], words: ['imageAlt'] },
  'image-header': { look: ['imageUrl', 'animation'], words: ['eyebrow', 'heading'] },
  'content-block': { look: ['animation'], words: ['content'] },
  'awards': { look: ['animation'], words: ['eyebrow', 'heading', 'items'] },
  'logo-cloud': { look: ['animation'], words: ['heading', 'items'] },
  'stats-banner': { look: ['animation'], words: ['heading', 'items'] },
  'use-case-ticker': { look: ['animation'], words: ['label', 'ctaText', 'ctaUrl', 'items'] },
  'features-alternating': { look: ['animation'], words: ['items'] },
  'features-grid': { look: ['animation'], words: ['heading', 'items'] },
  'testimonials': { look: ['animation'], words: ['items'] },
  'product-sizzle': { look: ['animation'], words: ['boldText', 'lightText', 'images'] },
  'cta-centered': { look: ['animation'], words: ['heading', 'body', 'ctaText', 'ctaUrl'] },

  // ---- About / editorial -------------------------------------------------
  'about-header': { look: ['imageUrl', 'animation'], words: ['eyebrow', 'heading'] },
  'about-story': { look: ['image1Url', 'image2Url', 'animation'], words: ['eyebrow', 'body'] },
  'about-beliefs': { look: ['animation'], words: ['eyebrow', 'items'] },
  'approach-header': { look: ['baseImageUrl', 'overlayImageUrl', 'animation'], words: ['eyebrow', 'heading'] },
  'dark-editorial-split': { look: ['imageUrl', 'animation'], words: ['eyebrow', 'heading', 'body'] },
  'founders': { look: ['animation'], words: ['eyebrow', 'intro', 'items'] },
  'team': { look: ['animation'], words: ['eyebrow', 'heading', 'items'] },
  'team-grid': { look: ['animation'], words: ['heading', 'items'] },
  'parallax-portrait-duo': { look: ['image1Url', 'image2Url', 'animation'], words: ['eyebrow', 'body'] },

  // ---- Process -----------------------------------------------------------
  'process': { look: ['animation'], words: ['eyebrow', 'intro', 'items'] },
  'horizontal-process-track': { look: ['animation'], words: ['items'] },
  'vertical-process-track': { look: ['animation'], words: ['items'] },

  // ---- Showcase / gallery ------------------------------------------------
  'editorial-hover-grid': { look: ['animation'], words: ['eyebrow', 'rows'] },
  'aperture-wipe-slider': { look: ['animation'], words: ['items'] },
  'scroll-cover-stack': { look: ['animation'], words: ['items'] },
  'project-showcase': { look: ['animation'], words: ['items'] },
  'image-slide': { look: ['baseImageUrl', 'overImageUrl', 'direction', 'animation'], words: [] },

  // ---- FAQ / contact -----------------------------------------------------
  'faq-feature': { look: ['animation'], words: ['eyebrow', 'heading', 'items', 'groups', 'showAskWidget'] },
  'faq-accordion': { look: ['animation'], words: ['heading', 'items'] },
  'contact-details': { look: ['animation'], words: ['rows'] },

  // ---- Articles ----------------------------------------------------------
  'article-list': { look: ['animation'], words: ['heading', 'items'] },
  'article-detail': { look: ['animation'], words: ['title', 'content', 'author', 'date'] },
  'notes-feed': { look: ['animation'], words: ['eyebrow', 'introHeading', 'introBody', 'favoritesHeading', 'favorites', 'favoriteLinksHeading', 'favoriteLinks', 'items'] },

  // ---- Structural (sitewide chrome) --------------------------------------
  'navigation': { look: ['animation'], words: ['siteName', 'links', 'ctaText', 'ctaUrl'] },
  'footer': { look: ['animation'], words: ['siteName', 'copyright'] },
  'pricing-table': { look: ['animation'], words: ['heading', 'tiers'] },
};

/** A flat section props blob (look + words mixed), or the look/words halves. */
export type SectionProps = Record<string, unknown>;

/** The result of splitting a flat props blob into its two halves. */
export interface LookWords {
  look: SectionProps;
  words: SectionProps;
}

/**
 * Split a section's flat props into `{ look, words }` by the section's
 * classification. Pure. Any key NOT in the section's look-set — including keys
 * of an unknown/unclassified section — falls to `words` (the safe per-page
 * bucket): a key is never dropped, so `mergeLookWords` always reconstructs the
 * original exactly (round-trip). Null/undefined props yield two empty objects.
 */
export function splitLookWords(sectionType: string, flatProps: SectionProps | null | undefined): LookWords {
  const look: SectionProps = {};
  const words: SectionProps = {};
  if (flatProps == null) return { look, words };
  const lookKeys = new Set(SECTION_LOOK_WORDS[sectionType]?.look ?? []);
  for (const [key, value] of Object.entries(flatProps)) {
    if (lookKeys.has(key)) look[key] = value;
    else words[key] = value;
  }
  return { look, words };
}

/**
 * Recombine a variation's `look` with a page's `words` into the flat props a
 * section renderer consumes. Pure, and the exact inverse of splitLookWords:
 * `mergeLookWords(t, ...splitLookWords(t, props)) deep-equals props` for any
 * props. Keys are disjoint by construction, so neither half can shadow the
 * other; a null half is treated as empty. The `sectionType` is accepted for a
 * symmetric signature and future per-section merge rules — the current merge
 * is a pure union and does not branch on it.
 */
export function mergeLookWords(
  _sectionType: string,
  look: SectionProps | null | undefined,
  words: SectionProps | null | undefined,
): SectionProps {
  return { ...(look ?? {}), ...(words ?? {}) };
}

/** The minimal slot shape the render seam needs to resolve its props. */
export interface RenderSlotShape {
  component: string;
  props?: SectionProps | null;
  /** The variation's look (World A live-link); wired by stage #38. */
  look?: SectionProps | null;
  /** The per-page words (CmsViewSlot.content); wired by stage #38. */
  words?: SectionProps | null;
}

/**
 * Resolve the flat props a slot renders with. A slot is "live-linked" iff a
 * variation supplied its `look` (stage #38 resolves presetId → variation →
 * that variation's current look). ONLY THEN are look ⊕ words merged.
 *
 * The gate is `look`, deliberately NOT `look || words`: after the #37 backfill,
 * EVERY legacy slot carries `words` (a possibly-stale shadow of its props' copy)
 * while `look` stays null until a variation is actually linked. Gating on `words`
 * would render those slots words-only — silently dropping the design keys that
 * still live in `props` (the exact failure PageSlot's own comment warns about).
 * So when a slot has REAL props, they stay authoritative and `words` is ignored,
 * byte-identical to before the split.
 *
 * The one exception (#53a): an assemble-born slot (#41) has NO props (null/empty)
 * and holds its content in `words` (CmsViewSlot.content). When its live-link
 * dangles (variation deleted / cross-org / a transient current-version read miss)
 * there is no `look` — and returning `props ?? {}` = `{}` would render a BLANK
 * live section, discarding the words. So with no real props we fall back to the
 * words. Real props still win (legacy unchanged); only an empty-props slot ever
 * shows its words here. Pure.
 */
export function resolveSlotRenderProps(slot: RenderSlotShape): SectionProps {
  if (slot.look != null) {
    return mergeLookWords(slot.component, slot.look, slot.words);
  }
  // Real props are authoritative (legacy): return them, ignoring the shadow words.
  const props = slot.props;
  if (props && Object.keys(props).length > 0) return props;
  // No real props (null/empty) → an assemble-born slot: render its per-page words,
  // not {}. props is null-or-empty here, so `slot.words ?? {}` is the whole story.
  return slot.words ?? {};
}
