// Removing a section from a page.

import { z } from 'zod';
import { asCmsStorage } from '../storage/as-storage';
import { assertStructuralMatchIfCurrentlyConforms } from '../templates/structural-edit-guard';
import { isMasterView } from '../variations/master-view';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';
import { SlotNotInViewError, ViewVanishedError, masterLocked, pageNotFound, sectionNotFound, structureRefusal, touchViewAndLoadSlots } from './slot-support';

const RemoveSectionSchema = z.object({ slotId: z.string().min(1) });

export function removeSection<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      limit: { bucket: 'cms-view-slot-delete', kind: 'delete' },
      failure: { code: 'CMS_258', message: 'Failed to remove section' },
    },
    async ({ request, params, access, changed, note }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const id = params.id;
      if (!id) return pageNotFound('', organizationId, 'DELETE (slots)');

      // A page that is not the site's reads as null and is never the locked
      // one; it falls through to the delete, which then matches nothing.
      const view = await storage.cmsView.findFirst<{ route: string; template: string; isLocked: boolean }>({
        where: { id, organizationId },
        select: { route: true, isLocked: true, template: true },
      });
      if (isMasterView(view)) return masterLocked(note, id);

      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const validation = RemoveSectionSchema.safeParse(body);
      if (!validation.success) return json({ error: 'Validation failed', details: validation.error.issues }, { status: 400 });
      const { slotId } = validation.data;

      let page: unknown;
      try {
        page = await storage.$transaction(async tx => {
          if (view) {
            const current = await tx.cmsViewSlot.findMany<{ id: string; component: string }>({
              where: { viewId: id, view: { organizationId } },
              orderBy: { sortOrder: 'asc' },
              select: { id: true, component: true },
            });
            await assertStructuralMatchIfCurrentlyConforms(
              tx, organizationId, view,
              current.map(slot => slot.component),
              current.filter(slot => slot.id !== slotId).map(slot => slot.component),
            );
          }
          // The whole chain from section to page to site rides in one
          // filter, so a section that does not exist, is not on this page,
          // or is another site's all match nothing and are answered alike.
          const removed = await tx.cmsViewSlot.deleteMany({ where: { id: slotId, viewId: id, view: { organizationId } } });
          if (removed.count === 0) throw new SlotNotInViewError(slotId);
          return touchViewAndLoadSlots(tx, id, organizationId);
        });
      } catch (error) {
        // One code for the whole chain: telling a caller who owns neither
        // resource whether the page exists would leak it.
        if (error instanceof SlotNotInViewError) return sectionNotFound(note, error, id, organizationId, 'slot delete');
        if (error instanceof ViewVanishedError) return pageNotFound(error.viewId, organizationId, 'DELETE (slots)');
        const refusal = structureRefusal(error, note, 'slot removal', { viewId: id, organizationId });
        if (refusal) return refusal;
        throw error;
      }

      note('info', 'CMS slot removed', { viewId: id, slotId, organizationId });
      await changed({ scope: 'page', route: view!.route });
      return json(page);
    },
  );
}
