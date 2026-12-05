// One variation: how many pages use it, change it, or delete it.

import { z } from 'zod';
import { cmsError } from '../errors';
import { asCmsStorage } from '../storage/as-storage';
import { CMS_STORAGE_ERROR_CODES } from '../storage/types';
import { splitLookWords } from '../templates/look-words';
import { getVariationBlastRadius } from '../variations/variation-blast-radius';
import { inlineAndDeleteVariation } from '../variations/variation-delete';
import { createPresetVersion } from '../variations/variation-versions';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';
import { engineRefusal, pagesShowNewLook, unconfirmedBlastRadius, variationEvents, variationNotFound } from './variation-refusals';

const UpdateVariationSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(1000).nullable().optional(),
  props: z.record(z.string(), z.unknown()).optional(),
  sortOrder: z.number().int().min(0).optional(),
  confirmBlastRadius: z.number().int().min(0).optional(),
});

const storageCode = (error: unknown): unknown => (error as { code?: unknown } | null)?.code;

// Anything but a whole number of pages, zero or more, is no confirmation at
// all. An empty value must not count as a confirmed zero.
function confirmedPageCount(raw: string | null): number | undefined {
  const text = raw?.trim();
  if (text === undefined || text === '') return undefined;
  const count = Number(text);
  return Number.isInteger(count) && count >= 0 ? count : undefined;
}

export function readVariationBlastRadius<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_SECTION_PRESETS',
      limit: { bucket: 'cms-variation-blast-radius', kind: 'read' },
      failure: { code: 'CMS_232', message: 'Failed to load blast radius' },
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

      return json({ blastRadius: await getVariationBlastRadius(storage, organizationId, presetId) });
    },
  );
}

export function updateVariation<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_SECTION_PRESETS',
      limit: { bucket: 'cms-variation-edit', kind: 'update' },
      failure: { code: 'CMS_232', message: 'Failed to update variation' },
    },
    async ({ request, params, access, changed, note }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const { type, presetId } = params;
      const existing = type && presetId
        ? await storage.cmsSectionPreset.findFirst({ where: { id: presetId, sectionType: type, organizationId } })
        : null;
      if (!existing) return variationNotFound();

      const validation = UpdateVariationSchema.safeParse(await request.json());
      if (!validation.success) {
        return json({ error: 'Validation failed', issues: validation.error.issues }, { status: 400 });
      }
      const { props, confirmBlastRadius, ...meta } = validation.data;
      const hasMeta = Object.keys(meta).length > 0;
      if (props === undefined && !hasMeta) {
        const empty = cmsError('CMS_267', { presetId, sectionType: type });
        return json({ error: 'No update provided — supply props, name, description, or sortOrder', code: 'CMS_267', ref: empty.ref }, { status: 400 });
      }

      const vanished = (logged: string, context: Record<string, unknown>): Response => {
        const gone = cmsError('CMS_230', { presetId, sectionType: type, ...context });
        note('info', logged, { ref: gone.ref });
        return json({ error: 'Variation not found', code: 'CMS_230', ref: gone.ref }, { status: 404 });
      };

      let updated: unknown;
      try {
        if (props !== undefined) {
          // A new look changes every page using the variation.
          const unconfirmed = await unconfirmedBlastRadius(storage, organizationId, presetId, confirmBlastRadius, {
            code: 'CMS_262',
            error: 'This variation is used on other pages — confirm the blast radius to apply the change to all of them.',
            logged: 'Shared-variation edit refused pending blast-radius confirmation',
          }, note);
          if (unconfirmed) return unconfirmed;

          // Two edits at once both land, as consecutive versions; the later one is the current look.
          await createPresetVersion(
            storage,
            organizationId,
            presetId,
            {
              // History keeps the look only; the variation itself keeps everything it was given.
              versionProps: splitLookWords(type, props).look,
              presetProps: props,
              presetMeta: hasMeta ? meta : undefined,
              acknowledgedBlastRadius: confirmBlastRadius,
              // enforceBlastRadius: a page can start using the variation between the check above and the write.
              enforceBlastRadius: true,
              changedBy: access.userId,
              changeNote: 'Variation look edited',
            },
            variationEvents(note),
          );
        } else {
          // A name, description or position changes no page, so it needs no confirmation and makes no version.
          const written = await storage.cmsSectionPreset.updateMany({ where: { id: presetId, sectionType: type, organizationId }, data: meta });
          if (written.count === 0) return vanished('Metadata update matched no owned row (concurrent delete / cross-org)', { organizationId });
        }

        updated = await storage.cmsSectionPreset.findFirst({ where: { id: presetId, sectionType: type, organizationId } });
      } catch (error) {
        const refusal = engineRefusal(error, note);
        if (refusal) return refusal;
        if (storageCode(error) === CMS_STORAGE_ERROR_CODES.uniqueViolation) {
          const clash = cmsError('CMS_237', { error, sectionType: type, presetId });
          note('warn', 'Section preset name conflict', { ref: clash.ref });
          return json({ error: 'A variation with this name already exists', code: 'CMS_237', ref: clash.ref }, { status: 409 });
        }
        if (storageCode(error) === CMS_STORAGE_ERROR_CODES.recordNotFound) {
          return vanished('Section preset write hit a concurrent delete (P2025 backstop)', { error });
        }
        throw error;
      }
      if (!updated) return vanished('Variation vanished after write (concurrent delete)', { organizationId });
      if (props !== undefined) await pagesShowNewLook(storage, organizationId, presetId, changed);
      return json(updated);
    },
  );
}

export function removeVariation<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_SECTION_PRESETS',
      limit: { bucket: 'cms-variation-delete', kind: 'delete' },
      failure: { code: 'CMS_233', message: 'Failed to delete variation' },
    },
    async ({ request, params, access, note }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const { type, presetId } = params;
      const existing = type && presetId
        ? await storage.cmsSectionPreset.findFirst({ where: { id: presetId, sectionType: type, organizationId } })
        : null;
      if (!existing) return variationNotFound();

      const confirmBlastRadius = confirmedPageCount(new URL(request.url).searchParams.get('confirmBlastRadius'));
      try {
        const unconfirmed = await unconfirmedBlastRadius(storage, organizationId, presetId, confirmBlastRadius, {
          code: 'CMS_263',
          error: 'This variation is used on other pages — confirm the blast radius to delete it (its look is baked into each page first).',
          logged: 'In-use-variation delete refused pending blast-radius confirmation',
        }, note);
        if (unconfirmed) return unconfirmed;

        // The look is copied into every page using the variation before it goes, so no page changes.
        const result = await inlineAndDeleteVariation(storage, organizationId, presetId, confirmBlastRadius, variationEvents(note), true);
        return json({ deleted: true, inlinedSlotCount: result.inlinedSlotCount }, { status: 200 });
      } catch (error) {
        const refusal = engineRefusal(error, note);
        if (refusal) return refusal;
        throw error;
      }
    },
  );
}
