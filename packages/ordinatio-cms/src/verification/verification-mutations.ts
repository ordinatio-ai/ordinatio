// ===========================================
// CMS VERIFICATION — Mutations
// ===========================================
// State transition operations with audit trail.
// Every transition creates a CmsVerificationEvent.
// ===========================================

import { cmsError } from '../errors';
import type { CmsMutationCallbacks, VerificationStatus } from '../types';
import { transition } from './state-machine';
import { asCmsStorage } from '../storage/as-storage';

interface PrismaLike {
  cmsArtifact: {
    findUnique: (args: { where: { id: string } }) => Promise<Record<string, unknown> | null>;
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
  };
  cmsVerificationEvent: {
    create: (args: { data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
  };
}

async function transitionContent(
  db: unknown,
  entityType: string,
  entityId: string,
  toStatus: VerificationStatus,
  actorId: string | undefined,
  reason: string | undefined,
  callbacks: CmsMutationCallbacks | undefined,
  errorCode: string,
  eventType: string,
  activityAction: string,
  activityDesc: string
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  try {
    const content = await prisma.cmsArtifact.findUnique({ where: { id: entityId } });
    if (!content) {
      const err = cmsError(errorCode, { entityType, entityId });
      throw new Error(`[${err.ref}] Content not found`);
    }

    const fromStatus = content.status as VerificationStatus;
    transition(fromStatus, toStatus); // Throws if invalid

    const updated = await prisma.cmsArtifact.update({
      where: { id: entityId },
      data: {
        status: toStatus,
        ...(toStatus === 'VERIFIED' ? { publishedAt: new Date() } : {}),
      },
    });

    // Audit trail
    await prisma.cmsVerificationEvent.create({
      data: {
        entityType,
        entityId,
        fromStatus,
        toStatus,
        reason: reason ?? null,
        verifiedBy: actorId ?? null,
      },
    });

    await callbacks?.emitEvent?.(eventType, {
      entityType,
      entityId,
      fromStatus,
      toStatus,
      title: content.title,
    });

    await callbacks?.logActivity?.(activityAction, activityDesc, {
      entityType,
      entityId,
      fromStatus,
      toStatus,
    });

    return updated;
  } catch (error) {
    if (error instanceof Error && error.message.includes('CMS_')) throw error;
    const err = cmsError(errorCode, { entityType, entityId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Propose content for verification (DRAFT → PROPOSED).
 */
export async function proposeVerification(
  db: unknown,
  entityType: string,
  entityId: string,
  proposedBy?: string,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  return transitionContent(
    db, entityType, entityId, 'PROPOSED', proposedBy, undefined, callbacks,
    'CMS_206', 'cms.verification_proposed', 'CMS_VERIFICATION_PROPOSED',
    'Content submitted for review'
  );
}

/**
 * Approve verification (PROPOSED → VERIFIED).
 */
export async function approveVerification(
  db: unknown,
  entityType: string,
  entityId: string,
  approvedBy: string,
  reason?: string,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  return transitionContent(
    db, entityType, entityId, 'VERIFIED', approvedBy, reason, callbacks,
    'CMS_207', 'cms.verification_approved', 'CMS_VERIFICATION_APPROVED',
    'Content approved and published'
  );
}

/**
 * Reject verification (PROPOSED → DRAFT).
 */
export async function rejectVerification(
  db: unknown,
  entityType: string,
  entityId: string,
  reason: string,
  rejectedBy?: string,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  return transitionContent(
    db, entityType, entityId, 'DRAFT', rejectedBy, reason, callbacks,
    'CMS_208', 'cms.verification_rejected', 'CMS_VERIFICATION_REJECTED',
    `Content returned to draft: ${reason}`
  );
}

/**
 * Mark content as stale (VERIFIED → STALE).
 */
export async function markStale(
  db: unknown,
  entityType: string,
  entityId: string,
  reason: string,
  markedBy?: string,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  return transitionContent(
    db, entityType, entityId, 'STALE', markedBy, reason, callbacks,
    'CMS_209', 'cms.content_stale', 'CMS_CONTENT_STALE',
    `Content marked stale: ${reason}`
  );
}

/**
 * Deprecate content (any state → DEPRECATED). Terminal state.
 */
export async function deprecate(
  db: unknown,
  entityType: string,
  entityId: string,
  reason?: string,
  deprecatedBy?: string,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  return transitionContent(
    db, entityType, entityId, 'DEPRECATED', deprecatedBy, reason, callbacks,
    'CMS_210', 'cms.content_deprecated', 'CMS_CONTENT_DEPRECATED',
    'Content archived'
  );
}

/**
 * Mark stale content as current without changes (STALE → VERIFIED).
 * Used when referenced facts changed but content is still accurate.
 */
export async function markAsCurrent(
  db: unknown,
  entityType: string,
  entityId: string,
  verifiedBy: string,
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  return transitionContent(
    db, entityType, entityId, 'VERIFIED', verifiedBy, 'Confirmed content is still current', callbacks,
    'CMS_207', 'cms.verification_approved', 'CMS_CONTENT_REVERIFIED',
    'Content confirmed as current'
  );
}
