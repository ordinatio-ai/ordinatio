// ===========================================
// SECTION VARIATIONS V2 — AUTO NAMING (design rule 6)
// ===========================================
// A variation's name is auto-generated as an "Adjective Animal" pair (owner
// decision: ANIMAL ONLY — a variation NEVER carries a human-typed label, so a
// non-technical owner can't create two "Hero 2 (final)(real)" look-alikes that
// drift apart). "Swift Otter", "Calm Heron". Names must be unique per
// (sectionType, organizationId); the DB enforces that via
// @@unique([sectionType, organizationId, name]) and the CREATE path retries a
// fresh draw on a P2002 collision (see the route). This module is PURE — no DB,
// no I/O — so it is trivially testable and safe to call inside a retry loop.
// ===========================================
// DEPENDS ON: nothing (pure)
// USED BY: apps/web POST sections/[type] create path (with a P2002-retry loop)
// ===========================================

/**
 * Curated adjectives — calm, brand-appropriate, non-judgemental. Kept free of
 * words that imply quality ranking ("best", "final") so no name reads as
 * "the right one" — every variation is just a look, peers with the rest.
 */
export const VARIATION_ADJECTIVES: readonly string[] = [
  'Swift', 'Calm', 'Bold', 'Bright', 'Quiet', 'Warm', 'Cool', 'Soft',
  'Sharp', 'Gentle', 'Lively', 'Steady', 'Nimble', 'Serene', 'Vivid', 'Crisp',
  'Amber', 'Azure', 'Coral', 'Golden', 'Ivory', 'Jade', 'Slate', 'Umber',
  'Autumn', 'Winter', 'Summer', 'Spring', 'Dawn', 'Dusk', 'Misty', 'Sunny',
  'Velvet', 'Linen', 'Marble', 'Cedar', 'Willow', 'Hazel', 'Sage', 'Clay',
] as const;

/**
 * Curated animals — recognizable real species: mostly temperate small mammals,
 * woodland birds and waders, with a few larger or non-temperate species (bison,
 * moose, tapir) for variety. Every entry is a DISTINCT species — no coat-phase or
 * life-stage words (no "ermine"/"fawn"/"colt"), and never two entries for the
 * same animal. Small hunters (fox, kestrel) are fine; apex/aggressive-sounding
 * predators (shark, wolf) and cutesy pets are out — a brand's section
 * shouldn't be "Vicious Shark" or "Fluffy Kitten".
 */
export const VARIATION_ANIMALS: readonly string[] = [
  'Otter', 'Heron', 'Fox', 'Hare', 'Robin', 'Wren', 'Finch', 'Lark',
  'Sparrow', 'Swallow', 'Marten', 'Badger', 'Stoat', 'Vole', 'Lynx', 'Ibis',
  'Egret', 'Plover', 'Curlew', 'Kestrel', 'Merlin', 'Osprey', 'Raven', 'Magpie',
  'Beaver', 'Marmot', 'Hedgehog', 'Pika', 'Tapir', 'Gecko', 'Newt', 'Toad',
  'Bison', 'Elk', 'Moose', 'Weasel', 'Dormouse', 'Shrew', 'Teal', 'Godwit',
] as const;

/**
 * The size of the name space (adjectives × animals). Bounds how many distinct
 * auto-names can coexist for one (sectionType, organizationId) before the retry
 * loop must give up — see NAMING_MAX_ATTEMPTS. Exported so the caller's
 * exhaustion handling (and its test) can reason about the space.
 */
export const VARIATION_NAME_SPACE = VARIATION_ADJECTIVES.length * VARIATION_ANIMALS.length;

/**
 * How many fresh draws the CREATE path attempts before surfacing a naming
 * exhaustion error (CMS_268). A bounded loop, never unbounded.
 *
 * HONEST CHARACTERIZATION OF THE LIMIT (#59-1). The create route retries by
 * drawing a FRESH RANDOM name each attempt (not a systematic scan), so at
 * occupancy `p` (fraction of this section-type+org's name space already taken)
 * the chance ALL N independent draws collide — a SPURIOUS "no free name" while
 * free names still exist — is `p^N`:
 *   • realistic use: an owner has a handful of variations per section type, so
 *     p ≈ a few/1600 ≪ 1% → p^N is astronomically small; the FIRST draw
 *     essentially always lands. The old bound of 12 was already fine here.
 *   • stress: at a (wildly implausible) p = 0.9 — 1440 variations of ONE section
 *     in ONE org — the old N=12 gave 0.9^12 ≈ 28% spurious exhaustion. N=24
 *     halves that to 0.9^24 ≈ 8%, and every realistic p stays ~0. Raising N only
 *     costs extra DB round-trips in that impossible regime (bounded at N inserts).
 *
 * This is a RANDOM-retry bound, so it can never fully guarantee success at true
 * saturation — a zero-spurious-exhaustion fix would make the retry SYSTEMATIC
 * (draw without replacement / scan the free names), which lives in the create
 * route's loop (it holds the tried-set + does the DB inserts), not this pure
 * module. Tracked as debt CMS-VAR-59-1. The route reads THIS constant as its
 * bound, so raising it here tightens production directly.
 */
export const NAMING_MAX_ATTEMPTS = 24;

/**
 * Generate one "Adjective Animal" name. PURE: the randomness is injected, so a
 * test can pin an exact output and the CREATE path can retry deterministically
 * under a seeded generator if it ever wants to. Defaults to Math.random.
 *
 * @param random a () => number in [0, 1) — defaults to Math.random.
 */
export function generateVariationName(random: () => number = Math.random): string {
  const adjective = VARIATION_ADJECTIVES[Math.floor(random() * VARIATION_ADJECTIVES.length)];
  const animal = VARIATION_ANIMALS[Math.floor(random() * VARIATION_ANIMALS.length)];
  return `${adjective} ${animal}`;
}
