// A variation's past looks: list them, or make an earlier one current again.

import { z } from 'zod';
import { extractCmsRef, hasCmsRef } from '../errors';
import { asCmsStorage } from '../storage/as-storage';
import { listPresetVersions } from '../variations/variation-history';
import { revertPresetToVersion } from '../variations/variation-revert';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';
import { engineRefusal, pagesShowNewLook, unconfirmedBlastRadius, variationEvents, variationNotFound, variationVanished, variationsSwitch } from './variation-refusals';

const RevertSchema = z.object({
  targetVersion: z.number().int().min(1),
  confirmBlastRadius: z.number().int().min(0).optional(),
});

export function listVariationHistory<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_SECTION_PRESETS',
      also: variationsSwitch('Variation version history requires CMS_SECTION_VARIATIONS'),
      limit: { bucket: 'cms-variation-history', kind: 'read' },
      failure: { code: 'CMS_232', message: 'Failed to load version history' },
    },
    async ({ params, access }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const { type, presetId } = params;
      // The variation must be this site's, and of the section in the address.
      const existing = type && presetId
        ? await storage.cmsSectionPreset.findFirst({ where: { id: presetId, sectionType: type, organizationId } })
        : null;
      if (!existing) return variationNotFound();

      try {
        return json({ versions: await listPresetVersions(storage, organizationId, presetId) });
      } catch (error) {
        if (hasCmsRef(error, 'CMS_265')) return variationVanished();
        throw error;
      }
    },
  );
}

export function revertVariation<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_SECTION_PRESETS',
      also: variationsSwitch('Variation revert requires CMS_SECTION_VARIATIONS'),
      limit: { bucket: 'cms-variation-revert', kind: 'update' },
      failure: { code: 'CMS_232', message: 'Failed to revert variation' },
    },
    async ({ request, params, access, changed, note }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const { type, presetId } = params;
      const existing = type && presetId
        ? await storage.cmsSectionPreset.findFirst({ where: { id: presetId, sectionType: type, organizationId } })
        : null;
      if (!existing) return variationNotFound();

      let body: unknown;
      try {
        body = await request.json();
      } catch (unreadable) {
        // The parser's message can quote the body, so only its kind is logged.
        note('warn', 'Variation revert: request body was not JSON', { reason: unreadable instanceof Error ? unreadable.name : typeof unreadable });
        return json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const validation = RevertSchema.safeParse(body);
      if (!validation.success) {
        return json({ error: 'Validation failed', issues: validation.error.issues }, { status: 400 });
      }
      const { targetVersion, confirmBlastRadius } = validation.data;

      let version: Awaited<ReturnType<typeof revertPresetToVersion>>;
      try {
        // A revert changes the look of every page using the variation, exactly as an edit does.
        const unconfirmed = await unconfirmedBlastRadius(storage, organizationId, presetId, confirmBlastRadius, {
          code: 'CMS_262',
          error: 'This variation is used on other pages — confirm the blast radius to revert all of them.',
          logged: 'Shared-variation revert refused pending blast-radius confirmation',
        }, note);
        if (unconfirmed) return unconfirmed;

        version = await revertPresetToVersion(
          storage,
          organizationId,
          presetId,
          // enforceBlastRadius: a page can start using the variation between the check above and the write.
          { targetVersion, acknowledgedBlastRadius: confirmBlastRadius, enforceBlastRadius: true, changedBy: access.userId },
          variationEvents(note),
        );
      } catch (error) {
        if (hasCmsRef(error, 'CMS_270')) {
          const ref = extractCmsRef(error) ?? undefined;
          note('info', 'Revert target version not found', { ref });
          return json({ error: 'That version no longer exists — pick one from the history list.', code: 'CMS_270', ref }, { status: 404 });
        }
        if (hasCmsRef(error, 'CMS_265')) return variationVanished();
        const refusal = engineRefusal(error, note);
        if (refusal) return refusal;
        throw error;
      }
      await pagesShowNewLook(storage, organizationId, presetId, changed);
      return json({ version }, { status: 200 });
    },
  );
}
