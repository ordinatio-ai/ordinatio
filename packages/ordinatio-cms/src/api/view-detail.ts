// One page of a site, with its sections in order.

import { cmsError } from '../errors';
import { asCmsStorage } from '../storage/as-storage';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

export function getView<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      limit: { bucket: 'cms-view-get', kind: 'read' },
      failure: { code: 'CMS_VIEW_GET', message: 'Failed to fetch page' },
    },
    async ({ params, access }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const id = params.id;
      // Looked up with the site: an id alone would hand one site another's
      // page, drafts included. With no id the lookup is skipped, because it
      // would match any page.
      const view = id
        ? await storage.cmsView.findFirst({ where: { id, organizationId }, include: { slots: { orderBy: { sortOrder: 'asc' } } } })
        : null;
      if (!view) {
        const missing = cmsError('CMS_VIEW_NOT_FOUND', { viewId: id, organizationId, verb: 'GET' });
        return json({ error: 'Page not found', code: 'CMS_VIEW_NOT_FOUND', ref: missing.ref }, { status: 404 });
      }
      return json(view);
    },
  );
}
