// ===========================================
// SECTION VARIATIONS V2 — SELF-DESCRIBING ID CARD (design rule 7)
// ===========================================
// A variation carries its own identity so a fresh reader — human OR AI — can
// read the variation rules straight off the object without knowing the design
// doc: what it is, that it was forked from the (locked) Master, how many pages
// it is live-linked to, and that editing it changes exactly those pages at once
// (World A). PURE — no DB. The caller reads the LIVE blast-radius page count
// (getVariationBlastRadius, org-scoped) and passes it in as `usedOnPageCount`.
// ===========================================
// DEPENDS ON: ../templates/look-words (SECTION_LOOK_WORDS — pure, to know whether
//   the section type even HAS a shared look; #55)
// USED BY: master-sections gallery card (render), and any AI/consumer that wants
//   a section to describe itself. #41 (page-builder-by-name) reads `name`.
// ===========================================

import { SECTION_LOOK_WORDS } from '../templates/look-words';

/**
 * What do we know about a section type's SHARED LOOK? A genuine three-valued
 * domain — modeled as a named union so every consumer (human prose AND machine
 * fields) can carry the same three states without a boolean lying by omission:
 *  - `'shared'`  — registered AND has look keys: editing a variation fans out (World A).
 *  - `'none'`    — registered with `look: []` (product-grid, testimonials,
 *    features-grid, all process/showcase sections, …): a variation carries NO
 *    design keys, so editing it changes NOTHING on any live-linked page — the
 *    World-A "one edit updates every page" promise is vacuous, and must not be
 *    claimed (#55).
 *  - `'unknown'` — NOT in the registry (e.g. a section removed while variations
 *    still reference it): we genuinely don't know its look, so we make NO
 *    blast-radius claim in EITHER direction. Folding this into `'none'` would emit
 *    a confident "editing changes nothing" the system can't back — the same #55
 *    over-claim, relocated to the unknown edge. Every field derived below carries
 *    this third state end-to-end (statement hedges, `editingChangesPageCount` is
 *    null), so the machine consumer (#41) is never handed a false certainty.
 */
export type SharedLookState = 'shared' | 'none' | 'unknown';

/**
 * The shared-look state for a section type — the SINGLE SOURCE OF TRUTH every
 * surface that narrates blast-radius (the ID-card usage line, the edit dialog's
 * sharing context, any future page-builder copy) must key off, so none of them
 * can drift back into the #55 false "editing changes every page" claim for a
 * `look:[]` (or unknown) type. Exported so a client surface can classify without
 * building a whole ID card.
 */
export function sharedLookStateFor(sectionType: string): SharedLookState {
  // Object.hasOwn, not a bare index: a prototype-family key ('constructor',
  // '__proto__', 'toString', …) would otherwise read a truthy INHERITED value and
  // misclassify as 'none' (a confident false "no shared look" claim) instead of the
  // safe 'unknown' hedge. Only an OWN registry entry is a real classification.
  if (!Object.hasOwn(SECTION_LOOK_WORDS, sectionType)) return 'unknown';
  const entry = SECTION_LOOK_WORDS[sectionType];
  return (entry.look?.length ?? 0) > 0 ? 'shared' : 'none';
}

export interface VariationIdCardInput {
  /** The variation's preset id (cuid). */
  id: string;
  /** The auto-generated "Adjective Animal" name (design rule 6). */
  name: string;
  /** The registered section type, e.g. "hero-feature". */
  sectionType: string;
  /** A human label for the type, e.g. "Hero". Falls back to sectionType. */
  sectionLabel?: string | null;
  /** When the variation was forked from the Master. */
  createdAt: Date | string;
  /** LIVE distinct-page count the variation is live-linked to (blast radius). */
  usedOnPageCount: number;
}

export interface VariationIdCard {
  /** A stable discriminator so a consumer can recognise the shape. */
  kind: 'cms.variation.id-card';
  id: string;
  name: string;
  sectionType: string;
  sectionLabel: string;
  /** Always true — a variation is, by construction, a fork of the Master. */
  createdFromMaster: true;
  /** Always true — the Master is a locked reference; only variations are edited. */
  masterLocked: true;
  /** ISO-8601 creation timestamp (or null if the input date was unparseable). */
  createdAt: string | null;
  /** LIVE distinct-page count (blast radius). Never negative. */
  usedOnPageCount: number;
  /** How many pages an edit to this variation changes (World A). A true number for
   *  a registered type — `usedOnPageCount` when it has a shared look, `0` when it's
   *  `look:[]` (#55) — and `null` when the type is UNKNOWN, because we make NO
   *  blast-radius claim rather than a false `0`. */
  editingChangesPageCount: number | null;
  /** The section type's shared-look state — the single structured field a machine
   *  reads to know whether editing fans out. `'shared'` (World A), `'none'`
   *  (`look:[]`; no page changes), or `'unknown'` (unregistered; no claim). */
  sharedLookState: SharedLookState;
  /** A natural-language identity a fresh human/AI can read the rules off of. */
  statement: string;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

/**
 * Format a date as "Month D, YYYY" in UTC — deterministic regardless of the
 * host timezone (so the statement is stable across environments and tests).
 * Returns null for an unparseable input.
 */
function humanDateUTC(value: Date | string): { iso: string; human: string } | null {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const human = `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
  return { iso: d.toISOString(), human };
}

/** Coerce any caller value to a non-negative, finite integer page count. */
export function normalizePageCount(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

/**
 * The CANONICAL usage sentence for a variation, given its live page count — the
 * single source of truth for the World-A rule ("editing it changes exactly the
 * N pages it's on"). Both this module's ID-card `statement` AND the gallery card
 * consume it (via the @ordinatio/cms/variations client subpath) so the human
 * wording can never drift between the two surfaces. Third-person, so it reads
 * correctly in the card AND woven into the first-person statement.
 * `pageCount` is normalized (non-negative finite int) so 0 gets its own phrasing.
 *
 * Takes the raw `sectionType` and classifies it HERE (via sharedLookStateFor),
 * deliberately NOT a caller-supplied `SharedLookState`. Two failure modes this
 * closes that a state param can't: a caller passing a WRONG state literal (e.g. a
 * hardcoded 'shared'), and a caller passing `undefined`/garbage under `any` — both
 * re-emit the #55 false "editing changes every page" claim. With sectionType the
 * wrong-state case is unrepresentable, and an unregistered/garbage type resolves to
 * 'unknown' → a SAFE hedge, never the lie. This is the single classification
 * chokepoint every narrating surface routes through.
 */
export function variationUsageSentence(
  pageCount: number,
  sectionType: string,
): string {
  const n = normalizePageCount(pageCount);
  const sharedLook = sharedLookStateFor(sectionType);
  // #55 (unknown edge): an unregistered section type — we can't back ANY
  // blast-radius claim, so we hedge instead of asserting a confident "changes
  // nothing" (which would be the same over-claim #55 removes, just relocated).
  if (sharedLook === 'unknown') {
    return "I don't recognize this section type, so I can't say how editing this variation affects your pages — ask your developer before editing.";
  }
  // #55: a look:[] section type shares NO design — editing a variation of it does
  // not change any page. Tell the truth instead of promising a vacuous blast radius.
  if (sharedLook === 'none') {
    return n <= 0
      ? 'This section type has no shared look, so this variation is just a named starting point — editing it changes nothing on any page.'
      : `This section type has no shared look, so editing this variation does NOT change the ${n === 1 ? 'page' : `${n} pages`} it's on — each page keeps its own words.`;
  }
  if (n <= 0) return 'Not used on any page yet — editing it changes nothing until a page uses it.';
  return `Used on ${n} page${n === 1 ? '' : 's'} — editing it changes ${n === 1 ? 'that page' : 'those pages'} at once.`;
}

/**
 * Serialize a variation's self-describing identity card (design rule 7). Pure.
 * `usedOnPageCount` is normalized to a non-negative finite integer so a bad
 * caller value can never produce "used on -1 pages", a fractional count, or
 * "Infinity pages" in the statement.
 */
export function buildVariationIdCard(input: VariationIdCardInput): VariationIdCard {
  const sectionLabel = input.sectionLabel?.trim() || input.sectionType;
  const usedOnPageCount = normalizePageCount(input.usedOnPageCount);
  // Classified once here for the STRUCTURED fields; the `statement` below re-derives
  // via variationUsageSentence(sectionType) rather than being handed this verdict —
  // deliberate, so classification lives at the ONE chokepoint (sharedLookStateFor)
  // and no surface can be handed a stale/mismatched state. sharedLookStateFor is
  // pure and cheap, so the second call is free; it is not a duplicated fact-model.
  const sharedLookState = sharedLookStateFor(input.sectionType);
  // The blast-radius count carries all three states honestly (no field contradicts
  // the statement): World A fans out for a shared look, a `look:[]` type changes 0
  // pages, and an UNKNOWN type gets `null` — no claim, not a false `0` (#55).
  const editingChangesPageCount =
    sharedLookState === 'shared' ? usedOnPageCount
      : sharedLookState === 'none' ? 0
        : null;
  const date = humanDateUTC(input.createdAt);

  const createdClause = date
    ? `created from the Master on ${date.human}`
    : 'created from the Master';

  const statement =
    `I am ${input.name}, a variation of ${sectionLabel}, ${createdClause}. ` +
    `${variationUsageSentence(usedOnPageCount, input.sectionType)} ` +
    `The Master is a locked reference — I'm a copy of it, not the template itself.`;

  return {
    kind: 'cms.variation.id-card',
    id: input.id,
    name: input.name,
    sectionType: input.sectionType,
    sectionLabel,
    createdFromMaster: true,
    masterLocked: true,
    createdAt: date?.iso ?? null,
    usedOnPageCount,
    editingChangesPageCount,
    sharedLookState,
    statement,
  };
}
