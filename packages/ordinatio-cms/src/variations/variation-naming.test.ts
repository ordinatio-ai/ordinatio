// ===========================================
// TESTS: variation auto-naming (design rule 6)
// ===========================================
// The generator is PURE — randomness injected — so every property is pinned
// deterministically. The collision→re-generate behaviour is proven at the
// route level (the DB @@unique + P2002 retry); here we prove the generator's
// own contract: format, injected determinism, and that it only ever emits
// curated words.
// ===========================================

import { describe, it, expect } from 'vitest';
import {
  generateVariationName,
  VARIATION_ADJECTIVES,
  VARIATION_ANIMALS,
  VARIATION_NAME_SPACE,
  NAMING_MAX_ATTEMPTS,
} from './variation-naming';

/** A deterministic RNG returning each value in `seq` in turn, then repeating. */
function seededRandom(seq: number[]): () => number {
  let i = 0;
  return () => seq[i++ % seq.length];
}

describe('generateVariationName', () => {
  it('emits exactly "Adjective Animal" — two curated, capitalized words', () => {
    const name = generateVariationName(seededRandom([0, 0]));
    expect(name).toBe(`${VARIATION_ADJECTIVES[0]} ${VARIATION_ANIMALS[0]}`);
    const [adj, animal, ...rest] = name.split(' ');
    expect(rest).toHaveLength(0); // exactly two words
    expect(VARIATION_ADJECTIVES).toContain(adj);
    expect(VARIATION_ANIMALS).toContain(animal);
  });

  it('is a pure function of the injected RNG (same draws → same name)', () => {
    const draws = [0.42, 0.87];
    expect(generateVariationName(seededRandom(draws))).toBe(generateVariationName(seededRandom(draws)));
  });

  it('maps the two draws to the adjective index then the animal index', () => {
    // First draw selects the adjective, second selects the animal — a regression
    // that swapped them (or reused one draw for both) changes this exact pair.
    const adjIdx = 3;
    const animalIdx = 7;
    const rng = seededRandom([adjIdx / VARIATION_ADJECTIVES.length, animalIdx / VARIATION_ANIMALS.length]);
    expect(generateVariationName(rng)).toBe(`${VARIATION_ADJECTIVES[adjIdx]} ${VARIATION_ANIMALS[animalIdx]}`);
  });

  it('never indexes out of range at the top of the [0,1) interval', () => {
    // Math.floor(0.9999… * len) must stay < len — the last valid element, never undefined.
    const name = generateVariationName(seededRandom([0.999999, 0.999999]));
    expect(name).toBe(`${VARIATION_ADJECTIVES[VARIATION_ADJECTIVES.length - 1]} ${VARIATION_ANIMALS[VARIATION_ANIMALS.length - 1]}`);
    expect(name).not.toContain('undefined');
  });

  it('default Math.random path always yields a well-formed curated pair', () => {
    for (let n = 0; n < 200; n++) {
      const [adj, animal, ...rest] = generateVariationName().split(' ');
      expect(rest).toHaveLength(0);
      expect(VARIATION_ADJECTIVES).toContain(adj);
      expect(VARIATION_ANIMALS).toContain(animal);
    }
  });
});

describe('name-space constants', () => {
  it('VARIATION_NAME_SPACE equals adjectives × animals and is large enough to be practically collision-free', () => {
    expect(VARIATION_NAME_SPACE).toBe(VARIATION_ADJECTIVES.length * VARIATION_ANIMALS.length);
    expect(VARIATION_NAME_SPACE).toBeGreaterThanOrEqual(1000);
  });

  it('word lists have no duplicates (a duplicate would silently shrink the space)', () => {
    expect(new Set(VARIATION_ADJECTIVES).size).toBe(VARIATION_ADJECTIVES.length);
    expect(new Set(VARIATION_ANIMALS).size).toBe(VARIATION_ANIMALS.length);
  });

  it('the animal list holds distinct species — no coat-phase or life-stage words (the invariant the comment promises)', () => {
    // A semantic-duplicate guard the string-only Set() check can't catch: "Ermine"
    // is the stoat's winter coat, "Fawn/Doe/Colt/Foal/Roan" are life-stage/colour
    // words — each would either duplicate a species (Stoat) or not name one.
    const banned = ['Ermine', 'Fawn', 'Doe', 'Colt', 'Foal', 'Roan', 'Kitten', 'Cub', 'Calf'];
    for (const word of banned) expect(VARIATION_ANIMALS).not.toContain(word);
  });

  it('NAMING_MAX_ATTEMPTS is a small positive bound (the retry loop is bounded, never unbounded)', () => {
    expect(NAMING_MAX_ATTEMPTS).toBeGreaterThan(0);
    expect(NAMING_MAX_ATTEMPTS).toBeLessThan(VARIATION_NAME_SPACE);
  });

  it('#59-1: the bound PINS the documented spurious-exhaustion characterization (random retry, p^N)', () => {
    // The create route retries with a fresh random draw, so at occupancy p the
    // probability of a spurious "no free name" is p^NAMING_MAX_ATTEMPTS. Pin the
    // guarantees the doc comment makes, so a future lowering of the bound that
    // silently worsens them turns this red.
    const spuriousAt = (p: number) => Math.pow(p, NAMING_MAX_ATTEMPTS);
    // Realistic occupancy (≤~2% — a few dozen variations of one section type in one
    // org against a 1600 space): spurious exhaustion is effectively impossible.
    expect(spuriousAt(0.02)).toBeLessThan(1e-6);
    // Even at a wildly implausible 90% occupancy it stays under 10% (the raise from
    // 12→24 is what buys this: 0.9^12 ≈ 28% would FAIL this bar, 0.9^24 ≈ 8% passes).
    expect(spuriousAt(0.9)).toBeLessThan(0.1);
  });
});
