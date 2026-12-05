// ===========================================
// CMS VERIFICATION — State Machine
// ===========================================
// Pure functions for content lifecycle states.
// No database access — validates transitions only.
//
// States: DRAFT → PROPOSED → VERIFIED → STALE → DEPRECATED
// Rejected proposals return to DRAFT.
// Stale content can be re-edited (→ DRAFT) or re-verified (→ PROPOSED).
// ===========================================

import type { VerificationStatus } from '../types';
import { cmsError } from '../errors';

/**
 * Valid state transitions.
 * Key: from state. Value: set of valid "to" states.
 */
export const VALID_TRANSITIONS: Record<VerificationStatus, VerificationStatus[]> = {
  DRAFT: ['PROPOSED', 'DEPRECATED'],
  PROPOSED: ['VERIFIED', 'DRAFT', 'DEPRECATED'],      // DRAFT = rejected
  VERIFIED: ['STALE', 'DRAFT', 'DEPRECATED'],          // DRAFT = re-edit
  STALE: ['DRAFT', 'PROPOSED', 'DEPRECATED', 'VERIFIED'], // VERIFIED = mark as current
  DEPRECATED: [],                                       // Terminal state
};

/**
 * Check if a transition from one state to another is valid.
 * Pure function — no side effects.
 */
export function canTransition(from: VerificationStatus, to: VerificationStatus): boolean {
  const allowed = VALID_TRANSITIONS[from];
  if (!allowed) return false;
  return allowed.includes(to);
}

/**
 * Validate and return the new state. Throws CMS_200 on invalid transition.
 * Pure function — no side effects.
 */
export function transition(from: VerificationStatus, to: VerificationStatus): VerificationStatus {
  if (!VALID_TRANSITIONS[from]) {
    const err = cmsError('CMS_201', { from });
    throw new Error(`[${err.ref}] Unknown state: ${from}`);
  }

  if (!VALID_TRANSITIONS[to] && to !== 'DEPRECATED') {
    const err = cmsError('CMS_201', { to });
    throw new Error(`[${err.ref}] Unknown state: ${to}`);
  }

  if (!canTransition(from, to)) {
    const err = cmsError('CMS_200', { from, to, allowed: VALID_TRANSITIONS[from] });
    throw new Error(`[${err.ref}] Cannot transition from ${from} to ${to}. Allowed: ${VALID_TRANSITIONS[from].join(', ')}`);
  }

  return to;
}

/**
 * Get human-readable label for a verification status.
 */
export function getStatusLabel(status: VerificationStatus): string {
  const labels: Record<VerificationStatus, string> = {
    DRAFT: 'Draft',
    PROPOSED: 'Pending Review',
    VERIFIED: 'Published',
    STALE: 'Needs Update',
    DEPRECATED: 'Archived',
  };
  return labels[status] ?? status;
}

/**
 * Get the appropriate badge variant for a status.
 * Maps to UI badge styling: default (green), secondary (blue), outline (gray), destructive (red).
 */
export function getStatusBadge(status: VerificationStatus): { label: string; variant: string; color: string } {
  const badges: Record<VerificationStatus, { label: string; variant: string; color: string }> = {
    DRAFT: { label: 'Draft', variant: 'secondary', color: 'blue' },
    PROPOSED: { label: 'Pending Review', variant: 'outline', color: 'purple' },
    VERIFIED: { label: 'Published', variant: 'default', color: 'green' },
    STALE: { label: 'Needs Update', variant: 'outline', color: 'amber' },
    DEPRECATED: { label: 'Archived', variant: 'outline', color: 'gray' },
  };
  return badges[status] ?? { label: status, variant: 'outline', color: 'gray' };
}
