// ===========================================
// SECTION VARIATIONS V2 — CLIENT-SAFE SUBPATH (@ordinatio/cms/variations)
// ===========================================
// The PURE variation modules — no DB, no Prisma, no server-only imports — so a
// browser/client component can import them without pulling the server barrel
// (the `@ordinatio/cms` root re-exports Prisma-touching engine code, which would
// break a Next.js client bundle). The gallery card imports variationUsageSentence
// from HERE so the World-A usage wording has ONE source of truth shared with the
// ID-card serializer, never a hand-reimplementation that drifts.
// ===========================================

export {
  generateVariationName,
  VARIATION_ADJECTIVES,
  VARIATION_ANIMALS,
  VARIATION_NAME_SPACE,
  NAMING_MAX_ATTEMPTS,
} from './variation-naming';

export {
  buildVariationIdCard,
  variationUsageSentence,
  normalizePageCount,
  sharedLookStateFor,
} from './variation-id-card';
export type { VariationIdCard, VariationIdCardInput, SharedLookState } from './variation-id-card';

// The look/words CONTRACT is pure data (no DB/Prisma) — so the client-safe LOOK
// editor (#51) can read a section type's shared-design field keys
// (`SECTION_LOOK_WORDS[type].look`) without pulling the server barrel. Re-export
// only; the values still flow through the server engine's splitLookWords on save.
export { SECTION_LOOK_WORDS } from '../templates/look-words';
export type { SectionLookWords } from '../templates/look-words';

// Task #110: page-assembly.ts's own name-resolution logic is pure (its only
// deps — listSections, splitLookWords — are themselves DB-free), so the
// assemble-by-name dashboard form can reuse the REAL resolver for its
// convenience "which section did you mean" datalist lookup instead of hand-
// reimplementing a parallel, DRIFT-PRONE version of the same matching rules
// (an independent review caught exactly this: a hand-rolled `.find()` picked
// the FIRST ambiguous match, silently contradicting resolveSectionType's own
// documented "2+ matches → refuse, don't guess" rule).
export { normalizeName, matchByName, resolveSectionType } from './page-assembly';
export type { NameMatch, SectionResolution } from './page-assembly';

export { MASTER_VIEW_ROUTE, MASTER_LOCKED_MESSAGE, isMasterView } from './master-view';

// Not a variation, but the same need: one value the browser and the server must share.
export { DEFAULT_CUSTOM_TEMPLATE_COLLECTION } from '../templates/custom-template-defaults';

// The accepted file types, shared by the file picker and the upload check.
export { ALLOWED_IMAGE_TYPES, ALLOWED_VIDEO_TYPES, ALLOWED_ASSET_TYPES, ASSET_ACCEPT_ATTRIBUTE } from '../assets/asset-types';
