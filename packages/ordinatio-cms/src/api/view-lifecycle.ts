// Publishing, archiving or returning a page to draft.

import { z } from 'zod';
import { cmsError } from '../errors';
import { asCmsStorage } from '../storage/as-storage';
import { MASTER_LOCKED_MESSAGE, isMasterView } from '../variations/master-view';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';
import { markReferencedAssetsPublic } from './publish-assets';

const ActionSchema = z.object({ action: z.enum(['publish', 'archive', 'draft']) });

export function changeViewStatus<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      limit: { bucket: 'cms-view-action', kind: 'update' },
      failure: { code: 'CMS_VIEW_ACTION', message: 'Failed to execute action' },
    },
    async ({ request, params, access, changed, note }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const id = params.id;

      const missing = (): Response => {
        const gone = cmsError('CMS_VIEW_NOT_FOUND', { viewId: id, organizationId, verb: 'POST' });
        return json({ error: 'Page not found', code: 'CMS_VIEW_NOT_FOUND', ref: gone.ref }, { status: 404 });
      };

      // Without an id the lookups below would drop their page condition and
      // match any page of the site.
      if (!id) return missing();

      // Ownership and the lock come before the body is read: a page that is
      // not the site's, or is locked, is refused whatever the request holds.
      const existing = await storage.cmsView.findFirst<{ route: string; isLocked: boolean }>({ where: { id, organizationId } });
      if (!existing) return missing();

      // The master's status is frozen as well as its content: drafting or
      // archiving it would take the showcase offline. No flag can open it.
      if (isMasterView(existing)) {
        const locked = cmsError('CMS_259');
        note('info', 'CMS master edit refused — the master is locked', { viewId: id, ref: locked.ref });
        return json({ error: MASTER_LOCKED_MESSAGE, code: 'CMS_259', ref: locked.ref }, { status: 409 });
      }

      const validation = ActionSchema.safeParse(await request.json());
      if (!validation.success) {
        return json({ error: 'Validation failed', details: validation.error.issues }, { status: 400 });
      }
      const { action } = validation.data;
      const status = action === 'publish'
        ? { status: 'VERIFIED', publishedAt: new Date() }
        : action === 'archive'
          ? { status: 'DEPRECATED' }
          : { status: 'DRAFT', publishedAt: null };

      // The write names the site itself, and a miss is a 404: a page deleted
      // since the lookup must not be answered as changed.
      const written = await storage.cmsView.updateMany({ where: { id, organizationId }, data: status });
      if (written.count === 0) return missing();

      if (action === 'publish') {
        const marked = await markReferencedAssetsPublic(storage, organizationId, existing.route, note);
        note('info', 'CMS view publish marked referenced assets public', { viewId: id, organizationId, assetsMarkedPublic: marked });
      }
      // Every status change alters what visitors are served, not just publishing.
      await changed({ scope: 'page', route: existing.route });

      const view = await storage.cmsView.findFirst<{ status: string }>({ where: { id, organizationId }, include: { slots: { orderBy: { sortOrder: 'asc' } } } });
      if (!view) return missing();
      note('info', 'CMS view action', { viewId: id, action, newStatus: view.status });
      return json(view);
    },
  );
}
