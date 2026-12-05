// One piece of content: reading it, editing it, and moving it through the
// verification states.

import { z } from 'zod';
import { updateArtifact } from '../artifacts/artifact-mutations';
import { hasCmsRef } from '../errors';
import { asCmsStorage } from '../storage/as-storage';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

const UpdateContentSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  summary: z.string().max(2000).optional(),
  bodyHtml: z.string().optional(),
  tags: z.array(z.string()).optional(),
  changeNote: z.string().max(500).optional(),
});

const ActionSchema = z.object({
  action: z.enum(['publish', 'archive', 'propose', 'approve', 'reject', 'mark-current']),
  reason: z.string().max(1000).optional(),
});

// An owner may move content from any state to any other, including
// publishing archived content again; the mutations that refuse that are the
// strict contract for programs, not for people.
const STATUS_FOR_ACTION = {
  publish: 'VERIFIED',
  archive: 'DEPRECATED',
  propose: 'PROPOSED',
  approve: 'VERIFIED',
  reject: 'DRAFT',
  'mark-current': 'VERIFIED',
} as const;

const notFound = (): Response => json({ error: 'Content not found' }, { status: 404 });

export function getContent<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    { feature: 'CMS_ENABLED', failure: { code: 'CMS_250', message: 'Failed to get content' } },
    async ({ params, access }) => {
      const storage = asCmsStorage(access.storage);
      const { id } = params;
      // Looked up with the site: an id alone would hand one site another's
      // content, drafts included. With no id the lookup is skipped, because
      // it would match anything.
      const artifact = id
        ? await storage.cmsArtifact.findFirst({
            where: { id, organizationId: access.organizationId },
            include: { versions: { orderBy: { version: 'desc' }, take: 10 }, dependencies: true },
          })
        : null;
      return artifact ? json(artifact) : notFound();
    },
  );
}

export function updateContent<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      // Every edit makes a version, so an unlimited loop would make unlimited versions.
      limit: { bucket: 'cms-content-update', kind: 'update' },
      failure: { code: 'CMS_250', message: 'Failed to update content' },
    },
    async ({ request, params, access }) => {
      const validation = UpdateContentSchema.safeParse(await request.json());
      if (!validation.success) return json({ error: 'Validation failed', details: validation.error.issues }, { status: 400 });
      if (!params.id) return notFound();

      try {
        // The mutation finds the content for this site inside its own
        // transaction, so another site's id reads as missing, and it numbers
        // the version and moves the current-version pointer in the same step.
        return json(await updateArtifact(access.storage, access.organizationId, params.id, { ...validation.data, changedBy: access.userId }));
      } catch (error) {
        if (hasCmsRef(error, 'CMS_123')) return notFound();
        throw error;
      }
    },
  );
}

export function changeContentStatus<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      limit: { bucket: 'cms-content-action', kind: 'update' },
      failure: { code: 'CMS_250', message: 'Failed to perform action' },
    },
    async ({ request, params, access }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const validation = ActionSchema.safeParse(await request.json());
      if (!validation.success) return json({ error: 'Validation failed', details: validation.error.issues }, { status: 400 });
      const { action, reason } = validation.data;
      const { id } = params;
      if (!id) return notFound();
      const toStatus = STATUS_FOR_ACTION[action];

      // The lookup, the event and the change commit together, and the
      // starting status is read inside the transaction: read before it, a
      // concurrent action could make the event record a status the content
      // was no longer in.
      const updated = await storage.$transaction(async tx => {
        const existing = await tx.cmsArtifact.findFirst<{ status: string }>({ where: { id, organizationId } });
        if (!existing) return null;

        await tx.cmsVerificationEvent.create({
          data: {
            entityType: 'artifact',
            entityId: id,
            fromStatus: existing.status,
            toStatus,
            reason: reason ?? null,
            verifiedBy: access.userId,
            // Without the site, the event lands under the default one and
            // the site's own updates feed never sees it.
            organizationId,
          },
        });
        return tx.cmsArtifact.update({
          where: { id },
          data: { status: toStatus, ...(action === 'publish' || action === 'approve' ? { publishedAt: new Date() } : {}) },
        });
      });
      return updated ? json(updated) : notFound();
    },
  );
}
