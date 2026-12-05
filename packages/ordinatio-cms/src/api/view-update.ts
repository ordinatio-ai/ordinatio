// Editing one page: a section's words, the variation it follows, or the
// page's own custom CSS, all saved together or not at all.

import { z } from 'zod';
import { cmsError } from '../errors';
import { asCmsStorage } from '../storage/as-storage';
import { PAGE_CUSTOM_CSS_MAX_LENGTH } from '../templates/sanitize-page-css';
import { findSectionTransitionProblem, sectionTransitionSupport } from '../templates/section-transitions/render';
import { getSection } from '../templates/sections/types';
import { MASTER_LOCKED_MESSAGE, isMasterView } from '../variations/master-view';
import { guarded, json, refusalRef, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

const UpdateViewSchema = z.object({
  // Absent for a page-level edit that changes no section.
  slotId: z.string().optional(),
  // A plain object, because it becomes the section's static config and the
  // renderer expects one. null clears it: a non-null value always wins over a
  // variation's words, so a section can only start following a variation
  // once its old value is dropped.
  data: z.record(z.string(), z.unknown()).nullable().optional(),
  // A variation to follow, or null to stop following one.
  presetId: z.string().nullable().optional(),
  // The page's own words for a section that follows a variation. Not
  // nullable: nothing asks to blank a section's words, and a 400 beats doing
  // it by accident.
  content: z.record(z.string(), z.unknown()).optional(),
  // Checked against the length the renderer's sanitizer enforces, so the two
  // cannot drift. The length is read before trimming, so padding cannot slip
  // under it; whitespace alone means "off", the same as null.
  customCss: z.string().max(PAGE_CUSTOM_CSS_MAX_LENGTH).nullable().optional()
    .transform(value => (typeof value === 'string' && value.trim().length === 0 ? null : value)),
});

const sectionsInOrder = { slots: { orderBy: { sortOrder: 'asc' } } };

export function updateView<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      limit: { bucket: 'cms-view-slot-update', kind: 'update' },
      failure: { code: 'CMS_VIEW_UPDATE', message: 'Failed to update page' },
    },
    async ({ request, params, access, changed, enabled, note }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const id = params.id;

      const refuse = (status: number, code: string, error: string, context: Record<string, unknown> = {}): Response => {
        const refused = cmsError(code, { viewId: id, organizationId, ...context });
        return json({ error, code, ref: refused.ref }, { status });
      };
      const slotMissing = (slotId: string | undefined): Response => refuse(404, 'CMS_VIEW_SLOT_NOT_FOUND', 'Slot not found', { slotId });

      // With no id every filter below would drop its page condition and match
      // every page of the site, the locked one included.
      if (!id) return refuse(404, 'CMS_VIEW_NOT_FOUND', 'Page not found', { verb: 'PATCH' });

      // The lock is checked before the body is read and whatever flags are
      // on: a locked page refuses every write, and a flag must not be able to
      // open it. The lookup carries the site, so another site's page reads as
      // missing here and falls through to the 404 below.
      const guardView = await storage.cmsView.findFirst<{ route: string; isLocked: boolean }>({ where: { id, organizationId }, select: { route: true, isLocked: true } });
      if (isMasterView(guardView)) {
        const locked = cmsError('CMS_259');
        note('info', 'CMS master edit refused — the master is locked', { viewId: id, ref: locked.ref });
        return json({ error: MASTER_LOCKED_MESSAGE, code: 'CMS_259', ref: locked.ref }, { status: 409 });
      }

      const validation = UpdateViewSchema.safeParse(await request.json());
      if (!validation.success) {
        return json({ error: 'Validation failed', details: validation.error.issues }, { status: 400 });
      }
      const { slotId, data, presetId, content, customCss } = validation.data;

      // Section fields mean nothing without the section they apply to.
      if ((data !== undefined || presetId !== undefined || content !== undefined) && slotId === undefined) {
        return refuse(400, 'CMS_VIEW_EMPTY_UPDATE', 'data/presetId/content require slotId');
      }
      if (slotId === undefined && customCss === undefined) {
        return refuse(400, 'CMS_VIEW_EMPTY_UPDATE', 'No update provided — supply slotId (with data/presetId/content) or customCss');
      }
      // customCss counts as a change here, since it is saved even when the
      // named section is not changing.
      if (slotId !== undefined && data === undefined && presetId === undefined && content === undefined && customCss === undefined) {
        return refuse(400, 'CMS_VIEW_EMPTY_UPDATE', 'No update provided — supply data, presetId, or content');
      }

      if (customCss !== undefined && !(await enabled('CMS_PAGE_CUSTOM_CSS'))) {
        return json(
          { error: 'The page-level custom CSS escape hatch requires the CMS_PAGE_CUSTOM_CSS feature', code: 'FEATURE_DISABLED', ref: refusalRef('FEATURE_DISABLED') },
          { status: 400 },
        );
      }

      // The section must belong to this page, and the page to this site;
      // otherwise a section id from another site could be written through
      // any page of one's own.
      let slot: { component: string; slotName?: string; presetId: string | null } | null = null;
      if (slotId !== undefined) {
        slot = await storage.cmsViewSlot.findFirst({ where: { id: slotId, viewId: id, view: { organizationId } } });
        if (!slot) return slotMissing(slotId);

        // A section transition (how the section comes in and goes out while
        // a visitor scrolls) must be a word this section accepts: every move
        // for most sections, only the plain ones for a calm section, none
        // for the top and bottom bar. Checked wherever the two fields can be
        // written: the section's own data and its per-page words.
        const support = sectionTransitionSupport(slot.slotName ?? '', getSection(slot.component)?.meta);
        const badTransition = findSectionTransitionProblem(data, support) ?? findSectionTransitionProblem(content, support);
        if (badTransition) {
          const refused = cmsError('CMS_279', { viewId: id, organizationId, slotId, component: slot.component, field: badTransition.field });
          const allowedWords = badTransition.allowed.length > 0 ? `Use one of: ${badTransition.allowed.join(', ')} (or leave it out for no pick).` : 'This section takes no transitions.';
          return json(
            { error: `Unknown section transition in "${badTransition.field}". ${allowedWords}`, code: 'CMS_279', ref: refused.ref, field: badTransition.field, allowed: badTransition.allowed },
            { status: 400 },
          );
        }

        // Words saved onto a section that follows a variation would quietly
        // shadow it from then on. An empty object cannot shadow anything, and
        // naming presetId in the same request says the change is meant.
        const writesWords = typeof data === 'object' && data !== null && Object.keys(data).length > 0;
        if (writesWords && presetId === undefined && slot.presetId != null) {
          return refuse(
            409,
            'CMS_SLOT_LINKED_WRITE_REFUSED',
            'This section is linked to a shared variation — editing it here would silently break that link. Unlink it first (or edit the variation itself) to change its words.',
            { slotId, presetId: slot.presetId },
          );
        }
      }

      const slotChanges: Record<string, unknown> = {};
      if (data !== undefined) slotChanges.dataSource = data === null ? null : { type: 'static', config: data };
      if (content !== undefined) slotChanges.content = content;
      if (presetId !== undefined && slot) {
        // Only following a variation is gated. Unfollowing must stay possible
        // after a site turns variations off, or its sections stay stuck.
        if (presetId !== null) {
          if (!(await enabled('CMS_SECTION_VARIATIONS'))) {
            return json(
              { error: 'Live-linking a section to a variation requires the Section Variations feature', code: 'FEATURE_DISABLED', ref: refusalRef('FEATURE_DISABLED') },
              { status: 400 },
            );
          }
          // Refused the same way whether it is missing, another site's, or of
          // another section type, so nothing says which.
          const variation = await storage.cmsSectionPreset.findFirst({ where: { id: presetId, organizationId, sectionType: slot.component } });
          if (!variation) return refuse(404, 'CMS_230', 'Variation not found for this section type', { presetId, sectionType: slot.component });
        }
        slotChanges.presetId = presetId;
      }

      // Both writes name the site themselves rather than leaning on the
      // lookups above, and a miss on either is a 404: a page or section
      // deleted in between must not be answered as saved.
      const result = await storage.$transaction(async tx => {
        if (slotId !== undefined) {
          const written = await tx.cmsViewSlot.updateMany({ where: { id: slotId, viewId: id, view: { organizationId } }, data: slotChanges });
          if (written.count === 0) return { missing: 'slot' as const };
        }
        const touched = await tx.cmsView.updateMany({
          where: { id, organizationId },
          data: customCss === undefined ? { updatedAt: new Date() } : { updatedAt: new Date(), customCss },
        });
        if (touched.count === 0) return { missing: 'view' as const };
        const view = await tx.cmsView.findFirst<{ route: string }>({ where: { id, organizationId }, include: sectionsInOrder });
        return view ? { view } : { missing: 'view' as const };
      });

      if ('missing' in result) {
        return result.missing === 'slot'
          ? slotMissing(slotId)
          : refuse(404, 'CMS_VIEW_NOT_FOUND', 'Page not found', { verb: 'PATCH' });
      }
      await changed({ scope: 'page', route: result.view.route });
      return json(result.view);
    },
  );
}
