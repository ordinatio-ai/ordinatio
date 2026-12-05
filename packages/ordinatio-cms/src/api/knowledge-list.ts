// The kinds of fact a site keeps (its schema types), with their fields.
// `?kind=` picks which family to list; entities are the default.

import { asCmsStorage } from '../storage/as-storage';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

export function listKnowledgeTypes<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    { feature: 'CMS_ENABLED', failure: { code: 'CMS_251', message: 'Failed to list knowledge types' } },
    async ({ request, access }) => {
      const storage = asCmsStorage(access.storage);
      const kind = new URL(request.url).searchParams.get('kind') || 'entity';
      const items = await storage.cmsSchemaType.findMany({
        where: { kind, isActive: true, organizationId: access.organizationId },
        orderBy: { label: 'asc' },
      });
      return json({ items, total: items.length });
    },
  );
}
