// ===========================================
// ENTRANCE ANIMATION — resolver tests (Task #102)
// ===========================================
// See ./resolve.ts for the pure resolver this pins.
// ===========================================

import { describe, it, expect } from 'vitest';
import { resolveAnimationClass, ENTRANCE_ANIMATION_VALUES } from './resolve';

describe('resolveAnimationClass', () => {
  it('maps each real animation value to its exact CSS class, space-prefixed for template interpolation', () => {
    expect(resolveAnimationClass({ animation: 'fade-up' })).toBe(' ocms-fade-up');
    expect(resolveAnimationClass({ animation: 'fade-in' })).toBe(' ocms-fade-in');
    expect(resolveAnimationClass({ animation: 'slide-left' })).toBe(' ocms-slide-left');
    expect(resolveAnimationClass({ animation: 'slide-right' })).toBe(' ocms-slide-right');
  });

  // Deliberately a REAL, positive class — never empty string. An opt-in
  // animation field has a genuine "off" state (unlike direction/layout
  // enums elsewhere in this codebase, which always have SOME value) — an
  // observable class for that state, rather than a silent absence, is what
  // makes "no animation" as testable/debuggable as every other value, and
  // is what lets the LOOK_FIELD_OPTIONS cross-check test (apps/web's
  // look-field-options.test.ts) treat 'none' the same way it treats every
  // other curated option — a real marker to assert on, in both directions.
  it('"none" resolves to its own explicit marker class, not an empty string', () => {
    expect(resolveAnimationClass({ animation: 'none' })).toBe(' ocms-anim-none');
  });

  it('resolves to the "none" marker when animation is absent from props entirely', () => {
    expect(resolveAnimationClass({})).toBe(' ocms-anim-none');
  });

  it('resolves to the "none" marker for an unrecognized string value — fails safe at render time, never throws', () => {
    expect(resolveAnimationClass({ animation: 'spin-around-3-times' })).toBe(' ocms-anim-none');
  });

  it('resolves to the "none" marker for a non-string animation value (a malformed props blob must not crash rendering)', () => {
    expect(resolveAnimationClass({ animation: 42 })).toBe(' ocms-anim-none');
    expect(resolveAnimationClass({ animation: null })).toBe(' ocms-anim-none');
    expect(resolveAnimationClass({ animation: { style: 'fade-up' } })).toBe(' ocms-anim-none');
    expect(resolveAnimationClass({ animation: ['fade-up'] })).toBe(' ocms-anim-none');
  });

  it('resolves to the "none" marker when props itself is null or undefined — a malformed props blob must not crash rendering', () => {
    expect(resolveAnimationClass(null)).toBe(' ocms-anim-none');
    expect(resolveAnimationClass(undefined)).toBe(' ocms-anim-none');
  });

  it('ENTRANCE_ANIMATION_VALUES enumerates exactly the 5 real values, "none" first (the documented default)', () => {
    expect(ENTRANCE_ANIMATION_VALUES).toEqual(['none', 'fade-up', 'fade-in', 'slide-left', 'slide-right']);
  });
});
