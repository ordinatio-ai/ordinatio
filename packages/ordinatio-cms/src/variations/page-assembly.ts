// ===========================================
// SECTION VARIATIONS V2 — PAGE-BUILDING-BY-NAME (design rule 10 + stage 5)
// ===========================================
// The capstone. The owner names sections + variations in order ("Otter hero,
// then the Heron gallery, then the CTA") and the system ASSEMBLES a page from
// LIVE-LINKED variations — each slot references the named variation (World A).
//
// The load-bearing safety rule is CONFIRM-DON'T-GUESS (rule 10): an unknown or
// typo'd section OR variation name STOPS and asks — it NEVER silently guesses a
// nearest match or invents a section. And it is ALL-OR-NOTHING: if ANY name in
// the request fails to resolve, the WHOLE plan refuses (no partial page). This
// module produces the PLAN (resolve + refuse); the route turns an ok plan into a
// CmsView with live-linked slots.
//
// The pure matchers (normalizeName / matchByName / resolveSectionType) hold the
// resolution logic and are exhaustively unit-tested; planPageAssembly is the thin
// engine that fetches the org's variations (org-scoped) and aggregates refusals.
// ===========================================
// DEPENDS ON: ../templates/sections/types (listSections), ../templates/look-words
//   (splitLookWords) — both READ-only registry/pure helpers.
// USED BY: apps/web POST /api/cms/pages/assemble (the assemble endpoint)
// ===========================================

import { listSections } from '../templates/sections/types';
import { splitLookWords } from '../templates/look-words';
import type { SectionMeta } from '../templates/types';
import { asCmsStorage } from '../storage/as-storage';

/** Case/whitespace-insensitive normalization for name matching. */
export function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export interface NameMatch<T> {
  /** The exact (normalized) match, or null when there is none. */
  match: T | null;
  /** Display names to offer the owner when there is no exact match (rule 10). */
  suggestions: string[];
}

/**
 * Resolve a name against a candidate list by NORMALIZED exact match only — never
 * a fuzzy "nearest" auto-pick (that would be guessing). Rule 10 also forbids
 * guessing among an AMBIGUOUS set: if two candidates normalize to the same name
 * (the DB name unique is case-sensitive, so "Swift Otter" and "SWIFT OTTER" can
 * coexist), we do NOT silently pick one — we refuse and offer both as
 * suggestions. On no exact match, suggestions are candidates whose normalized
 * name overlaps the query (else the full list, capped), so the caller can ask
 * "did you mean X or Y?".
 */
export function matchByName<T extends { name: string }>(query: string, candidates: readonly T[]): NameMatch<T> {
  const q = normalizeName(query);
  // Empty-after-normalize guard (#59-5): a whitespace-only query passes the
  // route's Zod min(1) but normalizes to "". Without this guard the overlap
  // filter below (`n.includes("")` is true for EVERY candidate) would return an
  // arbitrary slice of ALL variations as "did you mean…" — guessing dressed up as
  // a suggestion, the exact confirm-don't-guess violation this module forbids. An
  // empty query cannot exact-match a real (non-empty) name either, so refuse
  // cleanly with NO suggestions.
  if (q === '') return { match: null, suggestions: [] };
  const exact = candidates.filter((c) => normalizeName(c.name) === q);
  if (exact.length === 1) return { match: exact[0], suggestions: [] };
  // Ambiguous exact (>1) — refuse, don't guess. NOTE on variations specifically:
  // unlike section human-names (which the registry does NOT keep unique — see
  // resolveSectionType's id-carrying suggestions), variation names are
  // SERVER-AUTO-GENERATED title-case "Adjective Animal" (#40) under a
  // case-sensitive @@unique([sectionType, organizationId, name]) — there are no
  // manual names, and the generator never emits a case/space variant of an
  // existing one. So two variations that normalize to the same name cannot occur
  // in practice; this branch is a defense-in-depth guard, not a reachable
  // dead-end (which is why it stays name-only rather than forcing a presetId
  // selector into the by-NAME input model).
  if (exact.length > 1) return { match: null, suggestions: exact.map((c) => c.name) };
  const overlapping = candidates.filter((c) => {
    const n = normalizeName(c.name);
    return n.includes(q) || q.includes(n);
  });
  const pool = overlapping.length > 0 ? overlapping : candidates;
  return { match: null, suggestions: pool.slice(0, 5).map((c) => c.name) };
}

export interface SectionResolution {
  /** The registered section id (CmsViewSlot.component), or null when unresolved. */
  sectionType: string | null;
  suggestions: string[];
}

/**
 * Resolve a section name/alias to a registered section type. Matches the owner's
 * word against BOTH the section id ("hero-feature") AND its human name ("Hero"),
 * normalized — exact only, never a fuzzy guess. Unresolved → suggestions.
 *
 * Generic over `{id, name}` (not hardcoded to the full `SectionMeta` shape) —
 * this function only ever reads `.id`/`.name`, so a caller with a LIGHTER
 * section shape (e.g. the assemble-by-name dashboard form's own
 * `GET /api/cms/sections` response, which omits SectionMeta's other fields)
 * can reuse this REAL resolver directly instead of hand-reimplementing a
 * parallel, drift-prone matching rule (Task #110's own review finding).
 */
export function resolveSectionType<T extends { id: string; name: string }>(query: string, sections: readonly T[]): SectionResolution {
  const q = normalizeName(query);
  // Empty-after-normalize guard (#59-5): symmetric with matchByName — a
  // whitespace-only section word normalizes to "" and would otherwise `includes`-
  // match every registered section into arbitrary suggestions. Refuse cleanly.
  if (q === '') return { sectionType: null, suggestions: [] };
  const exact = sections.filter((s) => normalizeName(s.name) === q || normalizeName(s.id) === q);
  // Registry ids are unique, but human names are NOT guaranteed unique. If the
  // query matches more than one DISTINCT section, refuse and offer them — never
  // silently pick the first (rule 10). One distinct match (even if the id and
  // name both hit the same section) resolves.
  const distinct = [...new Map(exact.map((s) => [s.id, s])).values()];
  if (distinct.length === 1) return { sectionType: distinct[0].id, suggestions: [] };
  // EVERY section suggestion carries its id — human names can collide, so a bare
  // name is a dead-end (the owner can't tell two "Hero"s apart and re-submits the
  // same ambiguous word). The id is the exact value to retry with (uniformly
  // across the ambiguous-exact and the no-exact overlap branches).
  if (distinct.length > 1) return { sectionType: null, suggestions: distinct.map(sectionSuggestion) };
  const overlapping = sections.filter((s) => {
    const name = normalizeName(s.name);
    const id = normalizeName(s.id);
    return name.includes(q) || id.includes(q) || q.includes(name) || q.includes(id);
  });
  const pool = overlapping.length > 0 ? overlapping : sections;
  return { sectionType: null, suggestions: pool.slice(0, 5).map(sectionSuggestion) };
}

/** "Name (id)" — an actionable section suggestion (the id is the exact retry value). */
function sectionSuggestion(s: { id: string; name: string }): string {
  return `${s.name} (${s.id})`;
}

export interface AssemblyItemInput {
  /** A registered section's exact id or name (case/whitespace-insensitive), e.g.
   *  "hero-feature" or "Hero — Feature". A colloquial word ("hero") matches nothing
   *  exactly — resolution refuses with suggestions (confirm-don't-guess). */
  section: string;
  /** The variation's exact name, e.g. "Swift Otter". */
  variationName: string;
}

export interface ResolvedSlot {
  /** Order in the page (0-based), from the request order. */
  sortOrder: number;
  sectionType: string;
  /** The resolved variation's preset id — the LIVE LINK the slot will carry. */
  presetId: string;
  /** The variation's canonical name (as stored), for echo-back. */
  variationName: string;
  /**
   * The variation's LOOK (its design keys) — INFORMATIONAL ONLY (echo-back /
   * debugging). It MUST NEVER be persisted onto the created slot (not into
   * `slot.content`, not `slot.props`): the look stays LIVE-LINKED through the
   * slot's `presetId` (World A), so every page using the variation renders its
   * CURRENT look. Baking `look` into the slot would FREEZE it per-page — the exact
   * anti-pattern the whole variation model exists to prevent — and, because
   * mergeLookWords lets words win on a key collision, a look key that leaked into
   * `words`/content would then silently OVERRIDE the live look at render. Only
   * `words` below is seeded (into `slot.content`). The assemble route's test pins
   * "content === words, no look keys" precisely so this contract can't regress.
   */
  look: Record<string, unknown>;
  /** The variation's example WORDS — seeded into slot.content as a starting point.
   *  Disjoint from `look` by construction (splitLookWords), so seeding words never
   *  carries a design key onto the page. */
  words: Record<string, unknown>;
}

export interface AssemblyRefusal {
  /** Which item in the request (0-based) failed to resolve. */
  index: number;
  /** Whether the SECTION name or the VARIATION name was the miss. */
  kind: 'section' | 'variation';
  /** The exact word the owner gave that did not resolve. */
  query: string;
  /** "Did you mean…" options (never auto-applied — rule 10). */
  suggestions: string[];
}

export type AssemblyPlan =
  | { ok: true; slots: ResolvedSlot[] }
  | { ok: false; refusals: AssemblyRefusal[] };

/** Minimal Prisma surface the planner reads (org-scoped variations). */
interface AssemblyDbClient {
  cmsSectionPreset: {
    findMany: (args: {
      where: { sectionType: string | { in: string[] }; organizationId: string };
      select: { id: true; name: true; props: true };
    }) => Promise<Array<{ id: string; name: string; props: unknown }>>;
  };
}

/**
 * Build the assembly plan for an ordered list of (section, variationName) items.
 * CONFIRM-DON'T-GUESS + ALL-OR-NOTHING: every item is resolved; if ANY item's
 * section OR variation name does not resolve to an exact match, the whole plan
 * refuses with EVERY miss collected (so the owner sees all questions at once) and
 * NO slots — the route must not create a partial page. Fully org-scoped: variation
 * lookups are filtered by organizationId, so a cross-org variation name never
 * resolves.
 *
 * @param organizationId REQUIRED — the tenant scope for every variation lookup.
 * @param sections defaults to the live registry; injectable for tests.
 */
export async function planPageAssembly(
  db: unknown,
  organizationId: string,
  items: readonly AssemblyItemInput[],
  sections: readonly SectionMeta[] = listSections(),
): Promise<AssemblyPlan> {
  const prisma: AssemblyDbClient = asCmsStorage(db);
  const refusals: AssemblyRefusal[] = [];
  const slots: ResolvedSlot[] = [];
  // Fetch each section type's variations at most once per call (an owner may use
  // the same section twice).
  const variationCache = new Map<string, Array<{ id: string; name: string; props: unknown }>>();

  for (let index = 0; index < items.length; index++) {
    const { section, variationName } = items[index];

    const sectionRes = resolveSectionType(section, sections);
    if (!sectionRes.sectionType) {
      refusals.push({ index, kind: 'section', query: section, suggestions: sectionRes.suggestions });
      continue;
    }
    const sectionType = sectionRes.sectionType;

    let variations = variationCache.get(sectionType);
    if (!variations) {
      variations = await prisma.cmsSectionPreset.findMany({
        where: { sectionType, organizationId },
        select: { id: true, name: true, props: true },
      });
      variationCache.set(sectionType, variations);
    }

    const variationRes = matchByName(variationName, variations);
    if (!variationRes.match) {
      refusals.push({ index, kind: 'variation', query: variationName, suggestions: variationRes.suggestions });
      continue;
    }

    const flatProps = (variationRes.match.props && typeof variationRes.match.props === 'object')
      ? (variationRes.match.props as Record<string, unknown>)
      : {};
    const { look, words } = splitLookWords(sectionType, flatProps);
    slots.push({
      sortOrder: index,
      sectionType,
      presetId: variationRes.match.id,
      variationName: variationRes.match.name,
      look,
      words,
    });
  }

  // ANY miss → the WHOLE request refuses. No partial page ever (rule 10).
  if (refusals.length > 0) return { ok: false, refusals };
  return { ok: true, slots };
}
