import { describe, it, expect } from 'vitest';
import { canTransition, transition, getStatusLabel, getStatusBadge, VALID_TRANSITIONS } from './state-machine';
import type { VerificationStatus } from '../types';

describe('canTransition', () => {
  it('allows DRAFT → PROPOSED', () => {
    expect(canTransition('DRAFT', 'PROPOSED')).toBe(true);
  });

  it('allows DRAFT → DEPRECATED', () => {
    expect(canTransition('DRAFT', 'DEPRECATED')).toBe(true);
  });

  it('allows PROPOSED → VERIFIED (approve)', () => {
    expect(canTransition('PROPOSED', 'VERIFIED')).toBe(true);
  });

  it('allows PROPOSED → DRAFT (reject)', () => {
    expect(canTransition('PROPOSED', 'DRAFT')).toBe(true);
  });

  it('allows VERIFIED → STALE', () => {
    expect(canTransition('VERIFIED', 'STALE')).toBe(true);
  });

  it('allows VERIFIED → DRAFT (re-edit)', () => {
    expect(canTransition('VERIFIED', 'DRAFT')).toBe(true);
  });

  it('allows STALE → DRAFT', () => {
    expect(canTransition('STALE', 'DRAFT')).toBe(true);
  });

  it('allows STALE → PROPOSED (re-verify)', () => {
    expect(canTransition('STALE', 'PROPOSED')).toBe(true);
  });

  it('allows STALE → VERIFIED (mark as current)', () => {
    expect(canTransition('STALE', 'VERIFIED')).toBe(true);
  });

  it('blocks DEPRECATED → anything (terminal state)', () => {
    expect(canTransition('DEPRECATED', 'DRAFT')).toBe(false);
    expect(canTransition('DEPRECATED', 'PROPOSED')).toBe(false);
    expect(canTransition('DEPRECATED', 'VERIFIED')).toBe(false);
    expect(canTransition('DEPRECATED', 'STALE')).toBe(false);
  });

  it('blocks DRAFT → VERIFIED (must go through PROPOSED)', () => {
    expect(canTransition('DRAFT', 'VERIFIED')).toBe(false);
  });

  it('blocks DRAFT → STALE', () => {
    expect(canTransition('DRAFT', 'STALE')).toBe(false);
  });

  it('returns false for unknown from state (guards `!allowed` condition)', () => {
    // Mutant: `ConditionalExpression → false` skips the guard and crashes on undefined.includes()
    expect(canTransition('UNKNOWN_STATE' as VerificationStatus, 'DRAFT')).toBe(false);
  });
});

describe('transition', () => {
  it('returns target state on valid transition', () => {
    expect(transition('DRAFT', 'PROPOSED')).toBe('PROPOSED');
    expect(transition('PROPOSED', 'VERIFIED')).toBe('VERIFIED');
    expect(transition('VERIFIED', 'STALE')).toBe('STALE');
  });

  it('throws CMS_200 on invalid transition', () => {
    expect(() => transition('DRAFT', 'VERIFIED')).toThrow('CMS_200');
  });

  it('throws CMS_201 on unknown from state', () => {
    expect(() => transition('UNKNOWN' as VerificationStatus, 'DRAFT')).toThrow('CMS_201');
  });

  it('throws with descriptive message including allowed transitions', () => {
    try {
      transition('DRAFT', 'STALE');
      expect.unreachable('Should have thrown');
    } catch (error) {
      expect((error as Error).message).toContain('PROPOSED');
      expect((error as Error).message).toContain('DEPRECATED');
    }
  });

  it('throws CMS_201 for unknown TO state (guards unknown-to check)', () => {
    // Mutant: `ConditionalExpression → false` skips the CMS_201 for unknown to-state,
    // causing CMS_200 (invalid transition) instead — caught by checking CMS_201 specifically
    expect(() => transition('DRAFT', 'UNKNOWN_TO' as VerificationStatus)).toThrow('CMS_201');
  });
});

describe('VALID_TRANSITIONS', () => {
  it('pins the exact transition graph — every state, every allowed target', () => {
    // toBeDefined passes with an empty list, which silently forbids every
    // transition; the full graph is the contract, so pin it exactly.
    expect(Object.keys(VALID_TRANSITIONS).sort()).toEqual(
      ['DEPRECATED', 'DRAFT', 'PROPOSED', 'STALE', 'VERIFIED']
    );
    expect(VALID_TRANSITIONS.DRAFT).toEqual(['PROPOSED', 'DEPRECATED']);
    expect(VALID_TRANSITIONS.PROPOSED).toEqual(['VERIFIED', 'DRAFT', 'DEPRECATED']);
    expect(VALID_TRANSITIONS.VERIFIED).toEqual(['STALE', 'DRAFT', 'DEPRECATED']);
    expect(VALID_TRANSITIONS.STALE).toEqual(['DRAFT', 'PROPOSED', 'DEPRECATED', 'VERIFIED']);
    expect(VALID_TRANSITIONS.DEPRECATED).toEqual([]);
  });

  it('DEPRECATED has no outgoing transitions', () => {
    expect(VALID_TRANSITIONS.DEPRECATED).toHaveLength(0);
  });
});

describe('getStatusLabel', () => {
  it('returns human-readable labels', () => {
    expect(getStatusLabel('DRAFT')).toBe('Draft');
    expect(getStatusLabel('PROPOSED')).toBe('Pending Review');
    expect(getStatusLabel('VERIFIED')).toBe('Published');
    expect(getStatusLabel('STALE')).toBe('Needs Update');
    expect(getStatusLabel('DEPRECATED')).toBe('Archived');
  });
});

describe('getStatusBadge', () => {
  it('returns badge config for each status', () => {
    const draft = getStatusBadge('DRAFT');
    expect(draft.label).toBe('Draft');
    expect(draft.color).toBe('blue');

    const published = getStatusBadge('VERIFIED');
    expect(published.label).toBe('Published');
    expect(published.color).toBe('green');

    const stale = getStatusBadge('STALE');
    expect(stale.label).toBe('Needs Update');
    expect(stale.color).toBe('amber');
  });

  it('returns correct variant for all statuses (kills ObjectLiteral → {} survivors)', () => {
    expect(getStatusBadge('DRAFT').variant).toBe('secondary');
    expect(getStatusBadge('PROPOSED').variant).toBe('outline');
    expect(getStatusBadge('VERIFIED').variant).toBe('default');
    expect(getStatusBadge('STALE').variant).toBe('outline');
    expect(getStatusBadge('DEPRECATED').variant).toBe('outline');
  });

  it('covers PROPOSED and DEPRECATED badges fully', () => {
    const proposed = getStatusBadge('PROPOSED');
    expect(proposed.label).toBe('Pending Review');
    expect(proposed.color).toBe('purple');

    const deprecated = getStatusBadge('DEPRECATED');
    expect(deprecated.label).toBe('Archived');
    expect(deprecated.color).toBe('gray');
  });
});
