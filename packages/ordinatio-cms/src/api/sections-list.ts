// The section library: every kind of section a page can use, with how many
// saved looks this site has for each.

import { asCmsStorage } from '../storage/as-storage';
import { listSections } from '../templates/sections/types';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

export function listSectionCatalog<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    { feature: 'CMS_SECTION_PRESETS', failure: { code: 'CMS_254', message: 'Failed to list sections' } },
    async ({ access }) => {
      const storage = asCmsStorage(access.storage);
      // One grouped count for the whole library, however many section kinds exist.
      const counts = await storage.cmsSectionPreset.groupBy<{ sectionType: string; _count: number }>({
        by: ['sectionType'],
        where: { organizationId: access.organizationId },
        _count: true,
      });
      const looksBySection = new Map(counts.map(group => [group.sectionType, group._count]));

      return json({
        sections: listSections().map(meta => ({
          id: meta.id,
          name: meta.name,
          category: meta.category,
          description: meta.description ?? null,
          variationCount: looksBySection.get(meta.id) ?? 0,
        })),
      });
    },
  );
}
