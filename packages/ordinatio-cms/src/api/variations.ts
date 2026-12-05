// A section's variations (its saved looks): list them, or save a new one.
// The system names every variation; a caller cannot choose the name.

import { z } from 'zod';
import { cmsError } from '../errors';
import { asCmsStorage } from '../storage/as-storage';
import { CMS_STORAGE_ERROR_CODES } from '../storage/types';
import { uniqueViolationColumns } from '../storage/violations';
import { splitLookWords } from '../templates/look-words';
import { getSection } from '../templates/sections/types';
import { NAMING_MAX_ATTEMPTS, generateVariationName } from '../variations/variation-naming';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

const CreateVariationSchema = z.object({
  description: z.string().max(1000).optional(),
  props: z.record(z.string(), z.unknown()),
});

const unknownSection = (status: number): Response => json({ error: 'Unknown section type', code: 'CMS_234' }, { status });

// A new name is drawn only when the clash is on the name. A clash that
// names other columns is a real fault and must not spin the loop; one that
// names no columns can only be the name here, since nothing else on a
// brand-new variation can clash.
function isNameTaken(error: unknown): boolean {
  if ((error as { code?: unknown } | null)?.code !== CMS_STORAGE_ERROR_CODES.uniqueViolation) return false;
  const columns = uniqueViolationColumns(error);
  return columns === null || columns.includes('name');
}

export function listVariations<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    { feature: 'CMS_SECTION_PRESETS', failure: { code: 'CMS_VARIATION_LIST', message: 'Failed to list variations' } },
    async ({ params, access }) => {
      const storage = asCmsStorage(access.storage);
      const type = params.type;
      if (!type || getSection(type) === null) return unknownSection(404);

      const variations = await storage.cmsSectionPreset.findMany({
        where: { sectionType: type, organizationId: access.organizationId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      });
      // "Base" is the section as it ships, before any saved look is applied.
      return json({ base: { sectionType: type, name: 'Base', props: {} }, variations });
    },
  );
}

export function createVariation<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_SECTION_PRESETS',
      limit: { bucket: 'cms-preset-create', kind: 'create' },
      failure: { code: 'CMS_231', message: 'Failed to create variation' },
    },
    async ({ request, params, access, note }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const type = params.type;
      if (!type || getSection(type) === null) return unknownSection(400);

      const validation = CreateVariationSchema.safeParse(await request.json());
      if (!validation.success) {
        return json({ error: 'Validation failed', issues: validation.error.issues }, { status: 400 });
      }
      const { description, props } = validation.data;
      // The first version records only the look: a variation's history is
      // the history of its shared design, not of any page's words.
      const { look } = splitLookWords(type, props);

      let lastClash: unknown;
      for (let attempt = 0; attempt < NAMING_MAX_ATTEMPTS; attempt++) {
        const name = generateVariationName();
        try {
          // The variation and its first version are saved together or not at all.
          const variation = await storage.$transaction(async tx => {
            const created = await tx.cmsSectionPreset.create<{ id: string }>({
              data: { sectionType: type, organizationId, name, description, props, sortOrder: 0 },
            });
            const version = await tx.cmsSectionPresetVersion.create<{ id: string }>({
              data: { presetId: created.id, version: 1, props: look, changedBy: access.userId, changeNote: 'Variation created' },
            });
            return tx.cmsSectionPreset.update({ where: { id: created.id }, data: { currentVersionId: version.id } });
          });
          return json(variation, { status: 201 });
        } catch (error) {
          if (!isNameTaken(error)) throw error;
          lastClash = error;
        }
      }

      const exhausted = cmsError('CMS_268', { sectionType: type, organizationId, attempts: NAMING_MAX_ATTEMPTS, error: lastClash });
      note('warn', 'Auto-naming exhausted for section variation', { ref: exhausted.ref });
      return json(
        {
          error: 'Could not find a free name for this variation — the name space for this section is effectively full. Remove some unused variations and try again.',
          code: 'CMS_268',
          ref: exhausted.ref,
        },
        { status: 409 },
      );
    },
  );
}
