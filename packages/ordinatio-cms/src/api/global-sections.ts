// The sections every page of a site shares (its navigation, its footer):
// read one, or set what it shows.

import { z } from 'zod';
import { cmsError } from '../errors';
import { GLOBAL_SECTION_KEYS } from '../ssg/global-sections';
import { asCmsStorage } from '../storage/as-storage';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

// Only the shape is checked here. What each field may hold depends on the
// section, and is checked when the section is rendered.
const UpdateGlobalSectionSchema = z.object({
  props: z.record(z.string(), z.unknown()),
});

// There is one row per key per site, and the key is also the name of the
// section that renders it, so an unknown key could never be shown.
function unknownKey(key: string | undefined): Response | null {
  if (key !== undefined && (GLOBAL_SECTION_KEYS as readonly string[]).includes(key)) return null;
  const refusal = cmsError('CMS_GLOBAL_SECTION_INVALID_KEY', { key });
  return json(
    { error: `"${key}" is not a valid sitewide section key. Accepted: ${GLOBAL_SECTION_KEYS.join(', ')}.`, code: 'CMS_GLOBAL_SECTION_INVALID_KEY', ref: refusal.ref },
    { status: 400 },
  );
}

export function getGlobalSection<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    { feature: 'CMS_ENABLED', failure: { code: 'CMS_GLOBAL_SECTION_UPDATE', message: 'Failed to read sitewide section' } },
    async ({ params, access }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const key = params.key;
      const refused = unknownKey(key);
      if (refused) return refused;

      const section = await storage.cmsGlobalSection.findUnique({ where: { key_organizationId: { key, organizationId } } });
      if (!section) {
        const missing = cmsError('CMS_GLOBAL_SECTION_NOT_FOUND', { key, organizationId });
        return json({ error: 'No sitewide section exists for this key yet', code: 'CMS_GLOBAL_SECTION_NOT_FOUND', ref: missing.ref }, { status: 404 });
      }
      return json(section);
    },
  );
}

export function updateGlobalSection<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      limit: { bucket: 'cms-global-section-update', kind: 'update' },
      failure: { code: 'CMS_GLOBAL_SECTION_UPDATE', message: 'Failed to update sitewide section' },
    },
    async ({ request, params, access, changed }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const key = params.key;
      const refused = unknownKey(key);
      if (refused) return refused;

      const validation = UpdateGlobalSectionSchema.safeParse(await request.json());
      if (!validation.success) {
        return json({ error: 'Validation failed', details: validation.error.issues }, { status: 400 });
      }
      const { props } = validation.data;

      // The first save creates the row; a site need not be seeded with one.
      const section = await storage.cmsGlobalSection.upsert({
        where: { key_organizationId: { key, organizationId } },
        create: { key, component: key, props, organizationId },
        update: { props },
      });

      // Every page shows this section, so the whole site has changed.
      await changed({ scope: 'site' });
      return json(section);
    },
  );
}
