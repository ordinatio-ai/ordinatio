// ===========================================
// CMS AGENT — Proposals
// ===========================================
// Agents propose content changes. Proposals
// enter the verification queue for human review.
// Agents can create new content, update existing
// content, or suggest field value changes.
//
// Task #32: org-scoped + transactional. Proposed
// artifacts/events are stamped with organizationId
// (the ""-org bucket is the module's documented
// regrowth fragile area); updates resolve the
// artifact ORG-SCOPED inside the write transaction
// and mint version numbers as max(version)+1 in-tx
// (count()+1 both raced concurrently and collided
// after any history gap — this was the package's
// last instance).
// ===========================================

import { cmsError, hasCmsRef } from '../errors';
import type { CmsMutationCallbacks } from '../types';
import { asCmsStorage } from '../storage/as-storage';

interface ModelClient {
  cmsArtifact: {
    create: (args: { data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
    findFirst: (args: { where: Record<string, unknown> }) => Promise<Record<string, unknown> | null>;
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
  };
  cmsArtifactVersion: {
    create: (args: { data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
    findFirst: (args: { where: Record<string, unknown>; orderBy: Record<string, unknown> }) => Promise<Record<string, unknown> | null>;
  };
  cmsVerificationEvent: {
    create: (args: { data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
  };
}

interface PrismaLike extends ModelClient {
  // Multi-write proposal flows commit atomically — the callback receives a
  // tx-scoped client.
  $transaction: <T>(fn: (tx: ModelClient) => Promise<T>) => Promise<T>;
}

/** A Prisma unique-constraint violation (mirrors artifact-mutations.isP2002). */
function isP2002(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'P2002';
}

/**
 * Bounded re-run for the version-number race (mirrored from
 * artifact-versions.ts — the wave's file-ownership boundary forbids a new
 * shared module; unify when the artifacts layer unfreezes).
 */
async function withVersionRaceRetry<T>(run: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (!isP2002(error)) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

export interface AgentProposal {
  agentRole: string;
  reason: string;
}

/**
 * Agent proposes a new content item.
 * Created as PROPOSED status — goes directly to review queue.
 *
 * @param organizationId — REQUIRED. The proposed artifact and its
 *   verification event are stamped with it.
 */
export async function proposeNewContent(
  db: unknown,
  organizationId: string,
  input: {
    contentType: string;
    title: string;
    slug: string;
    summary?: string;
    bodyHtml?: string;
    tags?: string[];
    agent: AgentProposal;
  },
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  let artifact: Record<string, unknown>;
  try {
    artifact = await prisma.$transaction(async (tx) => {
      // Scope the P2002→CMS_121 split to the create ALONE. The duplicate-slug
      // @@unique[contentType, slug, organizationId] is the ONLY conflict a user
      // can fix; the version/event writes below could gain their own unique
      // constraints one day, and a P2002 from THOSE is infra (CMS_260), not a
      // slug clash. A file-wide outer `if (isP2002)` would mislabel them the
      // exact way this split was created to stop — so the narrow catch here is
      // load-bearing, not defensive decoration.
      let created: Record<string, unknown>;
      try {
        created = await tx.cmsArtifact.create({
          data: {
            contentType: input.contentType,
            title: input.title,
            slug: input.slug,
            summary: input.summary ?? null,
            status: 'PROPOSED',
            organizationId,
            authorId: `agent:${input.agent.agentRole}`,
            tags: input.tags ?? [],
            metadata: { agentProposal: true, agentRole: input.agent.agentRole, reason: input.agent.reason },
          },
        });
      } catch (createError) {
        if (isP2002(createError)) {
          const err = cmsError('CMS_121', { contentType: input.contentType, slug: input.slug, organizationId, error: String(createError) });
          throw new Error(`[${err.ref}] ${err.description}`);
        }
        throw createError;
      }

      if (input.bodyHtml) {
        // A brand-new artifact has no versions — 1 is not a race.
        await tx.cmsArtifactVersion.create({
          data: {
            artifactId: created.id as string,
            version: 1,
            bodyHtml: input.bodyHtml,
            changedBy: `agent:${input.agent.agentRole}`,
            changeNote: input.agent.reason,
          },
        });
      }

      await tx.cmsVerificationEvent.create({
        data: {
          entityType: 'artifact',
          entityId: created.id as string,
          fromStatus: null,
          toStatus: 'PROPOSED',
          reason: `Agent (${input.agent.agentRole}): ${input.agent.reason}`,
          verifiedBy: `agent:${input.agent.agentRole}`,
          organizationId,
        },
      });

      return created;
    });
  } catch (error) {
    // The slug conflict (CMS_121) is thrown already-wrapped from the scoped
    // create-catch above — re-throw it verbatim, the user-correctable 409.
    if (hasCmsRef(error, 'CMS_121')) throw error;
    // CMS_260 (registered W6A in route-errors.ts): a genuine infra failure of
    // the create/version/verification-event transaction — INCLUDING a P2002
    // from the version/event writes, which is never a slug clash. Rolled back:
    // no partial artifact was written.
    const err = cmsError('CMS_260', { organizationId, slug: input.slug, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Outside the wrap: writes committed — a failing consumer callback must
  // propagate as the CALLER's error, never as a CMS_260 write failure.
  await callbacks?.emitEvent?.('cms.agent_proposal_submitted', {
    artifactId: artifact.id,
    title: input.title,
    agentRole: input.agent.agentRole,
    reason: input.agent.reason,
    type: 'new_content',
  });

  await callbacks?.logActivity?.('CMS_AGENT_PROPOSED_CONTENT',
    `Agent (${input.agent.agentRole}) proposed: ${input.title}`,
    { artifactId: artifact.id, reason: input.agent.reason }
  );

  return artifact;
}

/**
 * Agent proposes an update to existing content.
 * Creates a new version in PROPOSED status.
 *
 * @param organizationId — REQUIRED. The artifact is resolved org-scoped
 *   IN the write transaction: a cross-org artifactId behaves exactly like
 *   a nonexistent one (CMS_123).
 */
export async function proposeContentUpdate(
  db: unknown,
  organizationId: string,
  artifactId: string,
  input: {
    bodyHtml: string;
    agent: AgentProposal;
  },
  callbacks?: CmsMutationCallbacks
): Promise<Record<string, unknown>> {
  const prisma: PrismaLike = asCmsStorage(db);

  let version: Record<string, unknown>;
  let mintedVersionNumber: number;
  let existingTitle: unknown;
  try {
    const committed = await withVersionRaceRetry(() =>
      prisma.$transaction(async (tx) => {
        const existing = await tx.cmsArtifact.findFirst({ where: { id: artifactId, organizationId } });
        if (!existing) {
          const err = cmsError('CMS_123', { artifactId, organizationId });
          throw new Error(`[${err.ref}] ${err.description}`);
        }

        const latest = await tx.cmsArtifactVersion.findFirst({
          where: { artifactId },
          orderBy: { version: 'desc' },
        });
        const nextVersion = ((latest?.version as number | undefined) ?? 0) + 1;

        const createdVersion = await tx.cmsArtifactVersion.create({
          data: {
            artifactId,
            version: nextVersion,
            bodyHtml: input.bodyHtml,
            changedBy: `agent:${input.agent.agentRole}`,
            changeNote: `Agent proposal: ${input.agent.reason}`,
          },
        });

        const previousStatus = existing.status as string;
        await tx.cmsArtifact.update({
          where: { id: artifactId },
          data: {
            status: 'PROPOSED',
            currentVersionId: createdVersion.id as string,
            metadata: {
              ...(existing.metadata as Record<string, unknown> ?? {}),
              lastAgentProposal: {
                agentRole: input.agent.agentRole,
                reason: input.agent.reason,
                versionId: createdVersion.id,
                proposedAt: new Date().toISOString(),
              },
            },
          },
        });

        await tx.cmsVerificationEvent.create({
          data: {
            entityType: 'artifact',
            entityId: artifactId,
            fromStatus: previousStatus,
            toStatus: 'PROPOSED',
            reason: `Agent (${input.agent.agentRole}): ${input.agent.reason}`,
            verifiedBy: `agent:${input.agent.agentRole}`,
            organizationId,
          },
        });

        return { createdVersion, nextVersion, title: existing.title };
      })
    );
    version = committed.createdVersion;
    mintedVersionNumber = committed.nextVersion;
    existingTitle = committed.title;
  } catch (error) {
    if (hasCmsRef(error, 'CMS_123')) throw error;
    // CMS_261 (registered W6A in route-errors.ts): covers both version-mint
    // retry exhaustion and infra failures. A missing/cross-org artifact is
    // CMS_123, re-thrown above before this wrap.
    const err = cmsError('CMS_261', { artifactId, organizationId, error: String(error) });
    throw new Error(`[${err.ref}] ${err.description}: ${error instanceof Error ? error.message : String(error)}`);
  }

  // After commit — see proposeNewContent.
  await callbacks?.emitEvent?.('cms.agent_proposal_submitted', {
    artifactId,
    title: existingTitle,
    agentRole: input.agent.agentRole,
    reason: input.agent.reason,
    type: 'content_update',
    version: mintedVersionNumber,
  });

  return version;
}
