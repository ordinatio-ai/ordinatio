// ===========================================
// SECTION FIELD SCHEMA (Task #156, Batch 12)
// ===========================================
// A pure, server-safe (no React, no DB) function combining what this
// package already knows about a section's fields — its registered
// requiredProps/optionalProps (templates/types.ts's SectionMeta) and its
// look-vs-words classification (templates/look-words.ts's
// SECTION_LOOK_WORDS) — into one schema a GENERIC edit form can render
// from, without a hand-written React component per section type (see
// apps/web's current EDITOR_MAP, 16 of 65+ section types covered (re-
// counted directly against the real file, not re-guessed) — exactly the
// ceiling this task exists to remove).
//
// WIDGET-TYPE HEURISTIC, AND ITS REAL, DISCLOSED LIMIT: the original plan
// for this task described classifying a field as a repeatable "list" by
// checking whether its DEFAULT VALUE is an array at runtime. That is not
// possible from inside this package: the only per-section example-value
// map (SECTION_DEFAULTS) lives in apps/web, not here, and `SectionMeta`
// itself carries ONLY field names, no type information at all. So this
// heuristic is NAME-based, not value-based — see classifyWidget() below
// for the exact rules and their known false-positive/negative risk.
// ===========================================
// DEPENDS ON: ../templates/sections/types (getSection), ../templates/look-words
//   (SECTION_LOOK_WORDS), ../errors (cmsError), @ordinatio/errors (ModuleError)
// USED BY: ./client.tsx (GenericSectionForm, Task #157); any host app's own
//   field-driven editor UI
// ===========================================

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../errors';
import { getSection } from '../templates/sections/types';
import { SECTION_LOOK_WORDS } from '../templates/look-words';
import { sectionTransitionSupport } from '../templates/section-transitions/render';
import {
  SECTION_TRANSITION_IN_KEY,
  SECTION_TRANSITION_LABELS,
  SECTION_TRANSITION_OUT_KEY,
  allowedSectionTransitions,
} from '../templates/section-transitions/words';

export type SectionFieldWidget = 'text' | 'textarea' | 'image' | 'link' | 'list';

export interface SectionFieldDescriptor {
  /** The literal key this field is stored under in a slot's data/props. */
  key: string;
  /** A human-friendly label for this field — see humanizeFieldKey() below.
   *  Never the raw camelCase key; a form should always prefer this. */
  label: string;
  /** Which input a generic form should render for it. */
  widget: SectionFieldWidget;
  /**
   * True if this field is "look" (shared design — see SECTION_LOOK_WORDS'
   * own header for the real distinction) rather than "words" (per-page
   * copy). A field absent from BOTH halves of a section's classification
   * (should not happen for a real registered section — see this module's
   * own exhaustiveness test) defaults to false (treated as words, the
   * safer assumption: an unclassified field is more likely page content
   * than shared design).
   */
  isLook: boolean;
  /** True if `component.render()` requires this field to produce real output. */
  required: boolean;
}

/**
 * One of the two section-transition settings (how the section comes in, how
 * it goes out, while a visitor scrolls). Stored under `key` next to the
 * section's other fields. Leaving it out, or an empty string, means no pick.
 */
export interface SectionTransitionFieldDescriptor {
  key: string;
  label: string;
  /** Every word this section accepts for the setting, with what it does in plain language. Anything else is refused on save (CMS_279). */
  allowedValues: Array<{ value: string; label: string }>;
}

export interface SectionFieldSchema {
  componentId: string;
  fields: SectionFieldDescriptor[];
  /**
   * The section-transition settings this section takes: both, with every
   * move, for most sections; both, with only the plain moves, for a calm
   * section (questions and answers); none (an empty list) for the top bar
   * and the bottom bar. Kept apart from `fields` because they are the same
   * for every section and are not part of a section's own content.
   */
  transitions: SectionTransitionFieldDescriptor[];
}

/**
 * Fields whose real shape is a repeatable collection, by name — a hand-
 * maintained allowlist, not a suffix rule (a suffix rule like "ends in a
 * plural s" would misclassify a genuinely scalar field like `columns`,
 * which is a numeric column-count config value, not a list of columns).
 * Mirrors SECTION_LOOK_WORDS' own precedent of a hand-maintained override
 * list rather than a brittle automatic one. Sourced from a direct grep of
 * every requiredProps/optionalProps value across the real section
 * registry (packages/ordinatio-cms/src/templates/sections/*.ts) at the
 * time this was written — a future section introducing a new collection
 * field under a name not listed here will fall through to 'text' (the
 * safe default, never silently wrong in a destructive way — see
 * classifyWidget's own doc comment) until this list is updated.
 */
// A fixed, never-mutated allowlist built once at module init, not
// per-request/per-instance shared state, so Vercel's multi-instance
// concern (the rate-limiter incident this check exists for) doesn't apply.
// audit-ok: see deep-audit.sh's own Module-scope Map/Set check.
const LIST_FIELD_NAMES = new Set([
  'items', 'rows', 'tiers', 'links', 'images', 'breadcrumbs',
  'favoriteLinks', 'favorites', 'socialLinks',
]);

/**
 * Fields whose real value is multi-sentence prose (often real HTML, e.g.
 * `'<p>True custom starts with...</p>'`) rather than a short label/heading
 * — these render as a real multi-line textarea, not a single-line input a
 * long paragraph (or visible HTML tags) would make unreadable. Same
 * hand-maintained-allowlist precedent as LIST_FIELD_NAMES above, sourced
 * from a direct grep of every requiredProps/optionalProps value across the
 * real section registry. `answer`/`question` are included even though
 * neither is a real TOP-LEVEL field anywhere today (both only ever appear
 * inside an `items` array, e.g. a FAQ section's own item shape) — this set
 * is shared with the generic form's own per-list-item key classification
 * (see generic-section-form.tsx), where item keys come from runtime data,
 * not this registry, so a real FAQ answer genuinely does hit this path.
 */
// Same fixed, never-mutated, module-init allowlist precedent as
// LIST_FIELD_NAMES above — not per-request/per-instance shared state.
// audit-ok: see deep-audit.sh's own Module-scope Map/Set check.
const LONGTEXT_FIELD_NAMES = new Set([
  'body', 'content', 'description', 'intro', 'introBody', 'lead', 'quote',
  'details', 'answer', 'question',
]);

/**
 * A hand-maintained override for the small number of field names whose
 * mechanical camelCase-to-Title-Case expansion (the fallback below) reads
 * awkwardly or ambiguously to a non-technical editor — "Cta Url" doesn't
 * read as "the button's destination link" the way "Button Link" does.
 * Everything NOT listed here uses the mechanical fallback, which is
 * genuinely fine for the vast majority of real field names (`eyebrow` ->
 * "Eyebrow", `heading` -> "Heading", `subheading` -> "Subheading").
 */
const LABEL_OVERRIDES: Record<string, string> = {
  ctaText: 'Button Text',
  ctaUrl: 'Button Link',
  ctaText2: 'Second Button Text',
  ctaUrl2: 'Second Button Link',
  secondaryCtaText: 'Second Button Text',
  secondaryCtaUrl: 'Second Button Link',
  leftCtaText: 'Left Button Text',
  leftCtaUrl: 'Left Button Link',
  rightCtaText: 'Right Button Text',
  rightCtaUrl: 'Right Button Link',
  imageAssetId: 'Image',
  imageUrl: 'Image',
  backgroundAssetId: 'Background Image or Video',
  backgroundUrl: 'Background Image or Video',
  videoUrl: 'Background Video',
  posterAssetId: 'Video Poster Image',
  image1AssetId: 'First Image', image1Url: 'First Image', image1Alt: 'First Image Description',
  image2AssetId: 'Second Image', image2Url: 'Second Image', image2Alt: 'Second Image Description',
  baseImageAssetId: 'Base Image', baseImageUrl: 'Base Image', baseAlt: 'Base Image Description',
  overImageAssetId: 'Overlay Image', overImageUrl: 'Overlay Image', overlayAlt: 'Overlay Image Description',
  logoAssetId: 'Logo',
  altText: 'Image Description (for accessibility)',
  siteName: 'Site Name',
  subheadingPosition: 'Subheading Position',
  contentTopOffset: 'Content Top Offset',
  headingSize: 'Heading Size',
  styleOverrides: 'Advanced Style Overrides',
  socialLinks: 'Social Media Links',
  favoriteLinksHeading: 'Favorite Links — Heading',
  favoritesHeading: 'Favorites — Heading',
  introHeading: 'Intro Heading',
  introBody: 'Intro Text',
  bookingTitle: 'Booking Button Text',
  bookingTypeSlug: 'Booking Type',
  stickyReveal: 'Sticky Scroll Reveal',
};

/**
 * Converts a field's raw camelCase storage key into a human-friendly
 * label — LABEL_OVERRIDES first, then a mechanical camelCase ->
 * "Title Case" split (insert a space before each internal capital, then
 * capitalize the first letter) for everything else. Exported so a host
 * app's own list-item sub-editor (generic-section-form.tsx's
 * ListFieldEditor) can label a list item's own per-key fields — whose
 * keys come from runtime data, never this registry — the identical way.
 */
export function humanizeFieldKey(key: string): string {
  if (LABEL_OVERRIDES[key]) return LABEL_OVERRIDES[key];
  const spaced = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Classifies one field's widget kind from its NAME alone (see this
 * module's own header for why a value-based check isn't possible here).
 * Order matters: the CTA check must run before the generic image-URL
 * check, or a CTA url field (a link) would be misclassified as `image`
 * (every CTA url field in this registry also ends in some form of "Url").
 *
 * TRAILING-DIGIT VARIANTS (fixed by independent review, not caught by this
 * task's own build): a numbered variant like `ctaUrl2` (feature-sections.ts's
 * real `text-cta` section) ends in a digit, not literally "url"/"Url" — a
 * naive `.endsWith('url')`/`.endsWith('Url')` check misses it entirely and
 * silently falls through to `text`. Both regexes below explicitly allow
 * trailing digits (`\d*$`) so a future `imageUrl2`/`backgroundAssetId2`
 * doesn't reintroduce the identical gap.
 *
 * DISCLOSED FALSE-POSITIVE/NEGATIVE RISK (matches this package's own
 * disclosure convention — see SECTION_LOOK_WORDS' header for the
 * precedent): a field like `videoUrl`/`posterAssetId` classifies as
 * `image` — deliberate, matching Task #157's own `renderImageField`
 * callback, which is understood to cover image AND video uploads
 * together, not a hard claim that every such field is literally a still
 * image. A free-form object field (e.g. hero-feature's `styleOverrides`, a
 * map of CSS-variable overrides) has no dedicated widget kind and falls
 * through to `text` — a generic form should render it as a raw
 * JSON-shaped fallback, matching apps/web's existing `JsonFallbackEditor`
 * precedent, not attempt to field-ify it.
 *
 * BARE "url"/"link" MUST NOT MATCH IMAGE_URL_RE (fixed by independent
 * review, 2026-10-14, caught before this reached a real editor): a bare
 * `url` key — with no "image"/"background"/etc. prefix — is a real,
 * shipped list-item destination-link field (`logo-cloud.ts`'s
 * `LogoItem.url`, several `feature-sections.ts` item shapes' `item.url`),
 * and before this export was wired into the generic form's list-item
 * editor (generic-section-form.tsx's ListItemFieldInput), no TOP-LEVEL
 * SectionMeta prop was ever literally named `url` — so the regex's
 * false-positive sat dormant. A direct enumeration of every real
 * `*url`-suffixed identifier across the full section registry (`grep -rohE
 * "\b[a-zA-Z][a-zA-Z0-9]*[Uu]rl[0-9]*\b"`) confirms every genuine image/
 * video URL field already carries a real prefix (`imageUrl`,
 * `backgroundUrl`, `videoUrl`, `thumbnailUrl`...) — none is the bare word
 * `url` — so requiring at least one prefix character for IMAGE_URL_RE is a
 * precise fix, not a guess (Rule 16: enumerated, not assumed). The bare
 * word is then explicitly routed to `link` (BARE_LINK_KEYS below) rather
 * than left to fall through to the generic `text` default — `item.url`'s
 * real usage (`<a href="${item.url}">`) is a destination link, and `link`
 * is the honest widget for that, not just "the one that isn't wrong."
 * `link` itself is included for the same semantic class, even though no
 * currently-registered field uses it (confirmed via the same enumeration),
 * so a future section introducing one doesn't reopen this exact gap.
 */
const CTA_LINK_RE = /cta.*url\d*$/i;
const IMAGE_URL_RE = /.+url\d*$/i;
const IMAGE_ASSET_ID_RE = /assetid\d*$/i;
// Same fixed, never-mutated, module-init allowlist precedent as
// LIST_FIELD_NAMES/LONGTEXT_FIELD_NAMES above.
// audit-ok: see deep-audit.sh's own Module-scope Map/Set check.
const BARE_LINK_KEYS = new Set(['url', 'link']);

/**
 * Exported so the generic form's own list-item sub-editor
 * (generic-section-form.tsx's ListFieldEditor) can classify a nested
 * item's own per-key fields identically — those keys come from runtime
 * data (an existing list item), never this registry, but the same
 * name-based heuristic (and its same disclosed risk) applies just as well.
 */
export function classifyWidget(key: string): SectionFieldWidget {
  if (CTA_LINK_RE.test(key)) return 'link';
  if (BARE_LINK_KEYS.has(key)) return 'link';
  if (LIST_FIELD_NAMES.has(key)) return 'list';
  if (IMAGE_URL_RE.test(key) || IMAGE_ASSET_ID_RE.test(key)) return 'image';
  if (LONGTEXT_FIELD_NAMES.has(key)) return 'textarea';
  return 'text';
}

/**
 * Builds the full field schema for one registered component. Throws
 * CMS_347 for an id that isn't a registered section — fail loud, matching
 * this module's own established convention (assertStructuralMatch,
 * customTemplateRowToDefinition), never silently returning an empty
 * schema a caller might mistake for "this section genuinely has zero
 * fields."
 */
export function getSectionFieldSchema(componentId: string): SectionFieldSchema {
  const registration = getSection(componentId);
  if (!registration) {
    throw new ModuleError(cmsError('CMS_347', { componentId }));
  }
  const { meta } = registration;
  const lookWords = SECTION_LOOK_WORDS[componentId];
  const lookKeys = new Set(lookWords?.look ?? []);
  const requiredKeys = new Set(meta.requiredProps);

  // Required first, then optional — union by insertion order, deduplicated
  // (a key listed in both would otherwise appear twice; none currently do,
  // per the registry's own established requiredProps/optionalProps
  // disjointness, but this guards against a future one that does).
  const orderedKeys: string[] = [];
  const seen = new Set<string>();
  for (const key of [...meta.requiredProps, ...meta.optionalProps]) {
    if (seen.has(key)) continue;
    seen.add(key);
    orderedKeys.push(key);
  }

  const fields: SectionFieldDescriptor[] = orderedKeys.map((key) => ({
    key,
    label: humanizeFieldKey(key),
    widget: classifyWidget(key),
    isLook: lookKeys.has(key),
    required: requiredKeys.has(key),
  }));

  return { componentId, fields, transitions: transitionFields(componentId, meta) };
}

function transitionFields(componentId: string, meta: { transitions?: 'all' | 'calm' | 'none' }): SectionTransitionFieldDescriptor[] {
  // The top bar and the bottom bar are told apart by their section id here,
  // the same names their slots carry on a page.
  const support = sectionTransitionSupport(componentId, meta);
  if (support === 'none') return [];
  const allowed = allowedSectionTransitions(support);
  const describe = (words: readonly string[]) => words.map(value => ({ value, label: SECTION_TRANSITION_LABELS[value as keyof typeof SECTION_TRANSITION_LABELS] }));
  return [
    { key: SECTION_TRANSITION_IN_KEY, label: 'How this section comes in (when it slides over the one before)', allowedValues: describe(allowed.in) },
    { key: SECTION_TRANSITION_OUT_KEY, label: 'How this section goes out', allowedValues: describe(allowed.out) },
  ];
}
