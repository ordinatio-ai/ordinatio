// What a new page can be started from: the page templates that ship with the
// active theme plus the ones this site saved for itself, and the sections
// available to fill them.

import { resolveTemplateCandidates } from '../templates/registry';
import { listSections } from '../templates/sections/types';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

export function listTemplateCatalog<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    { feature: 'CMS_ENABLED', failure: { code: 'CMS_255', message: 'Failed to load templates' } },
    async ({ access }) => {
      const templates = await resolveTemplateCandidates(access.storage, access.organizationId);
      return json(
        {
          sections: listSections(),
          templates: templates.map(template => ({
            id: template.id,
            name: template.name,
            description: template.description,
            collection: template.collection,
            defaultSections: template.defaultSections,
          })),
        },
        // The list differs per site, so no shared cache may keep one site's
        // answer and serve it to another.
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    },
  );
}
