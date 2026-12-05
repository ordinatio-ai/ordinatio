// Putting a page's sections in a new order.

import { z } from 'zod';
import { asCmsStorage } from '../storage/as-storage';
import { assertStructuralMatchIfCurrentlyConforms } from '../templates/structural-edit-guard';
import { isMasterView } from '../variations/master-view';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';
import { SlotNotInViewError, ViewVanishedError, masterLocked, pageNotFound, sectionNotFound, structureRefusal, touchViewAndLoadSlots } from './slot-support';

const ReorderSchema = z.object({
  // Bounded because each section takes its own write inside one transaction,
  // and the bound turns an unbounded count of round trips into a small
  // fixed one, refused before any query runs. A section named twice is a
  // contradiction, so it is refused. The same position may be given to two
  // sections: only the sections sent are written, so uniqueness across the
  // page could not be promised anyway, and the next full reorder settles it.
  order: z.array(z.object({ slotId: z.string(), sortOrder: z.number().int().min(0) }))
    .min(1)
    .max(50)
    .refine(order => new Set(order.map(item => item.slotId)).size === order.length, { message: 'Duplicate slotId in reorder' }),
});

export function reorderSections<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      limit: { bucket: 'cms-view-slot-reorder', kind: 'update' },
      failure: { code: 'CMS_257', message: 'Failed to reorder' },
    },
    async ({ request, params, access, changed, note }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const id = params.id;
      if (!id) return pageNotFound('', organizationId, 'PATCH (slots)');

      // The lock comes before the body is read, so a malformed request aimed
      // at the locked page is refused with 409, not 400.
      const view = await storage.cmsView.findFirst<{ route: string; template: string; isLocked: boolean }>({ where: { id, organizationId } });
      if (!view) return pageNotFound(id, organizationId, 'PATCH (slots)');
      if (isMasterView(view)) return masterLocked(note, id);

      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const validation = ReorderSchema.safeParse(body);
      if (!validation.success) return json({ error: 'Validation failed', details: validation.error.issues }, { status: 400 });
      const { order } = validation.data;

      let page: unknown;
      try {
        page = await storage.$transaction(async tx => {
          // Read inside the transaction, so the order checked is the order
          // written over. Two requests changing one page at the same moment
          // can still both pass their own check; closing that needs row
          // locks this storage does not offer.
          const current = await tx.cmsViewSlot.findMany<{ id: string; component: string; sortOrder: number }>({
            where: { viewId: id, view: { organizationId } },
            orderBy: { sortOrder: 'asc' },
            select: { id: true, component: true, sortOrder: true },
          });
          // Two required sections given the same position are ordered here
          // by who came first; storage promises no order for ties, so the
          // order a visitor sees may differ.
          const next = new Map(order.map(item => [item.slotId, item.sortOrder]));
          const proposed = current
            .map(slot => ({ component: slot.component, sortOrder: next.get(slot.id) ?? slot.sortOrder }))
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map(slot => slot.component);
          await assertStructuralMatchIfCurrentlyConforms(tx, organizationId, view, current.map(slot => slot.component), proposed);

          for (const item of order) {
            const written = await tx.cmsViewSlot.updateMany({ where: { id: item.slotId, viewId: id, view: { organizationId } }, data: { sortOrder: item.sortOrder } });
            if (written.count === 0) throw new SlotNotInViewError(item.slotId);
          }
          return touchViewAndLoadSlots(tx, id, organizationId);
        });
      } catch (error) {
        if (error instanceof SlotNotInViewError) return sectionNotFound(note, error, id, organizationId, 'reorder');
        if (error instanceof ViewVanishedError) return pageNotFound(error.viewId, organizationId, 'PATCH (slots)');
        const refusal = structureRefusal(error, note, 'reorder', { viewId: id, organizationId });
        if (refusal) return refusal;
        throw error;
      }

      note('info', 'CMS slots reordered', { viewId: id, count: order.length, organizationId });
      await changed({ scope: 'page', route: view.route });
      return json(page);
    },
  );
}
