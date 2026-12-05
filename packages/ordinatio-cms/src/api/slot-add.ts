// Adding a section to a page.

import { z } from 'zod';
import { cmsError } from '../errors';
import { asCmsStorage } from '../storage/as-storage';
import { getActiveTheme } from '../themes/active';
import { getSection } from '../templates/sections/types';
import { assertStructuralMatchIfCurrentlyConforms } from '../templates/structural-edit-guard';
import { isMasterView } from '../variations/master-view';
import { guarded, json, refusalRef, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';
import { ViewVanishedError, masterLocked, pageNotFound, structureRefusal, touchViewAndLoadSlots } from './slot-support';

const AddSectionSchema = z.object({
  slotName: z.string().min(1).max(100),
  // Only a registered section, so a mistyped name is refused instead of
  // creating a section that renders nothing.
  component: z.string().min(1).max(100).refine(name => getSection(name) !== null, { message: 'Unknown section component' }),
  sortOrder: z.number().int().min(0).optional(),
  // Start the section already following a variation, skipping the separate
  // link step an existing section needs.
  presetId: z.string().optional(),
});

export function addSection<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      limit: { bucket: 'cms-view-slot-add', kind: 'create' },
      failure: { code: 'CMS_256', message: 'Failed to add section' },
    },
    async ({ request, params, access, changed, enabled, note }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const id = params.id;
      // With no id the lookups below would drop their page condition.
      if (!id) return pageNotFound('', organizationId, 'POST (slots)');

      // A body that cannot be read is reported only after the lock, so the
      // locked page refuses it with 409 like any other request.
      let body: unknown;
      let unreadable = false;
      try {
        body = await request.json();
      } catch {
        unreadable = true;
      }

      const view = await storage.cmsView.findFirst<{ route: string; template: string; isLocked: boolean }>({ where: { id, organizationId } });
      if (!view) return pageNotFound(id, organizationId, 'POST (slots)');
      if (isMasterView(view)) return masterLocked(note, id);

      if (unreadable) return json({ error: 'Invalid JSON body' }, { status: 400 });
      const validation = AddSectionSchema.safeParse(body);
      if (!validation.success) return json({ error: 'Validation failed', details: validation.error.issues }, { status: 400 });
      const { slotName, sortOrder, presetId } = validation.data;
      const component = validation.data.component;

      let followed: string | null = null;
      if (presetId !== undefined) {
        if (!(await enabled('CMS_SECTION_VARIATIONS'))) {
          return json(
            { error: 'Live-linking a section to a variation requires the Section Variations feature', code: 'FEATURE_DISABLED', ref: refusalRef('FEATURE_DISABLED') },
            { status: 400 },
          );
        }
        // Refused the same way whether it is missing, another site's, or of
        // another section type, so nothing says which.
        const variation = await storage.cmsSectionPreset.findFirst({ where: { id: presetId, organizationId, sectionType: component } });
        if (!variation) {
          const missing = cmsError('CMS_230', { presetId, organizationId, sectionType: component });
          return json({ error: 'Variation not found for this section type', code: 'CMS_230', ref: missing.ref }, { status: 404 });
        }
        followed = presetId;
      }

      // A section that follows a variation starts empty: an empty config
      // resolves to nothing, so the variation's look and the page's words
      // show at once, exactly as if it were linked afterwards.
      const starter = followed ? {} : getActiveTheme().sectionDefaults[component] ?? {};
      const position = sortOrder ?? 99;

      let page: unknown;
      try {
        page = await storage.$transaction(async tx => {
          // Adding a second copy of a required section can put it ahead of
          // another required one, so an addition is checked like any other
          // edit, against the order read inside this transaction.
          const current = await tx.cmsViewSlot.findMany<{ component: string; sortOrder: number }>({
            where: { viewId: id, view: { organizationId } },
            orderBy: { sortOrder: 'asc' },
            select: { component: true, sortOrder: true },
          });
          const proposed = [...current, { component, sortOrder: position }].sort((a, b) => a.sortOrder - b.sortOrder).map(slot => slot.component);
          await assertStructuralMatchIfCurrentlyConforms(tx, organizationId, view, current.map(slot => slot.component), proposed);

          // The create has no filter of its own, so the page is confirmed as
          // the site's again inside this same transaction.
          const anchor = await tx.cmsView.findFirst({ where: { id, organizationId }, select: { id: true } });
          if (!anchor) throw new ViewVanishedError(id);
          await tx.cmsViewSlot.create({
            data: { viewId: id, slotName, component, dataSource: { type: 'static', config: starter }, presetId: followed, sortOrder: position },
          });
          return touchViewAndLoadSlots(tx, id, organizationId);
        });
      } catch (error) {
        if (error instanceof ViewVanishedError) return pageNotFound(error.viewId, organizationId, 'POST (slots, create-anchor)');
        const refusal = structureRefusal(error, note, 'add-section', { viewId: id, organizationId });
        if (refusal) return refusal;
        throw error;
      }

      note('info', 'CMS slot added', { viewId: id, slotName, component, organizationId });
      await changed({ scope: 'page', route: view.route });
      return json(page, { status: 201 });
    },
  );
}
