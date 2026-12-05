// Content health for one site: how much is published, waiting or out of
// date, and one score for the dashboard.

import { asCmsStorage } from '../storage/as-storage';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

export function summarizeContentHealth<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    { feature: 'CMS_ENABLED', failure: { code: 'CMS_253', message: 'Failed to get health summary' } },
    async ({ access }) => {
      const storage = asCmsStorage(access.storage);
      const organizationId = access.organizationId;
      const withStatus = (status: string) => storage.cmsArtifact.count({ where: { status, organizationId } });
      const [published, draft, stale, pending, deprecated, staleDependencies, schemaTypes] = await Promise.all([
        withStatus('VERIFIED'),
        withStatus('DRAFT'),
        withStatus('STALE'),
        withStatus('PROPOSED'),
        withStatus('DEPRECATED'),
        // A dependency has no organization of its own; it belongs to its artifact's.
        storage.cmsDependency.count({ where: { isStale: true, artifact: { organizationId } } }),
        storage.cmsSchemaType.findMany({ where: { kind: 'entity', isActive: true, organizationId }, orderBy: { label: 'asc' } }),
      ]);

      // Retired content is left out of the score: it is neither good nor a problem.
      const active = published + draft + stale + pending;
      const score = active > 0 ? Math.round((published / active) * 100) : 100;

      return json({ score, published, draft, stale, pending, deprecated, staleDependencies, schemaTypes });
    },
  );
}
