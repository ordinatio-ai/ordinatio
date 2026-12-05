// Page templates a site saved from its own pages: list them, save a page's
// sections as a new one, delete one.

import { z } from 'zod';
import { cmsError } from '../errors';
import { asCmsStorage } from '../storage/as-storage';
import { CMS_STORAGE_ERROR_CODES } from '../storage/types';
import { guarded, json, type CmsHandler, type HandlerContext } from './guarded';
import type { CmsAccess, CmsHost } from './host';

const SaveTemplateSchema = z.object({
  viewId: z.string().min(1),
  name: z.string().min(1).max(300),
  description: z.string().max(2000).optional(),
});

interface SourceSlot { slotName: string; component: string; props: unknown; sortOrder: number }

// A request the caller can correct still leaves with a reference, so a
// report of "it said CMS_240" can be matched to one log line.
function refuse(note: HandlerContext['note'], status: number, code: string, error: string, logged: string, context: Record<string, unknown>): Response {
  const refusal = cmsError(code, context);
  note('warn', logged, { ref: refusal.ref });
  return json({ error, code: refusal.code, ref: refusal.ref }, { status });
}

export function listPageTemplates<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    { feature: 'CMS_ENABLED', failure: { code: 'CMS_244', message: 'Failed to list page templates' } },
    async ({ access }) => {
      const storage = asCmsStorage(access.storage);
      const items = await storage.cmsPageTemplate.findMany({
        where: { organizationId: access.organizationId },
        orderBy: { createdAt: 'desc' },
      });
      return json({ items });
    },
  );
}

export function savePageTemplate<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      limit: { bucket: 'cms-page-template-create', kind: 'create' },
      failure: { code: 'CMS_244', message: 'Failed to save page template' },
    },
    async ({ request, access, note }) => {
      const storage = asCmsStorage(access.storage);
      const organizationId = access.organizationId;
      const validation = SaveTemplateSchema.safeParse(await request.json());
      if (!validation.success) {
        return json({ error: 'Validation failed', details: validation.error.issues }, { status: 400 });
      }
      const { viewId, name, description } = validation.data;

      const view = await storage.cmsView.findFirst<{ slots: SourceSlot[] }>({
        where: { id: viewId, organizationId },
        include: { slots: { orderBy: { sortOrder: 'asc' } } },
      });
      if (!view) {
        return refuse(note, 404, 'CMS_240', 'Page not found', 'Save-as-template: source view not found', { viewId });
      }
      if (view.slots.length === 0) {
        return refuse(note, 400, 'CMS_241', 'Page has no sections — add sections before saving as template', 'Save-as-template: view has no slots', { viewId });
      }

      // Only what is needed to rebuild the sections: a template must not
      // carry the source page's own row ids or links.
      const slots = view.slots.map(slot => ({
        slotName: slot.slotName,
        component: slot.component,
        props: slot.props,
        sortOrder: slot.sortOrder,
      }));

      let template: { id: string };
      try {
        template = await storage.cmsPageTemplate.create<{ id: string }>({
          data: { name, description: description ?? null, slots, organizationId },
        });
      } catch (error) {
        // A name already in use is the caller's to correct, not a fault.
        if ((error as { code?: unknown } | null)?.code !== CMS_STORAGE_ERROR_CODES.uniqueViolation) throw error;
        return refuse(note, 409, 'CMS_245', 'A template with this name already exists', 'Page template name conflict', { name });
      }

      note('info', 'Page template saved', { templateId: template.id, sourceViewId: viewId, slotCount: slots.length });
      return json(template, { status: 201 });
    },
  );
}

export function deletePageTemplate<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    { feature: 'CMS_ENABLED', failure: { code: 'CMS_243', message: 'Failed to delete page template' } },
    async ({ params, access, note }) => {
      const storage = asCmsStorage(access.storage);
      const id = params.id;
      // The template must belong to this site before it is deleted by id. A
      // missing id is refused here: a lookup with no id would match any of
      // the site's templates.
      const existing = id ? await storage.cmsPageTemplate.findFirst({ where: { id, organizationId: access.organizationId } }) : null;
      if (!existing) {
        return refuse(note, 404, 'CMS_242', 'Template not found', 'Template delete: not found under caller org', { templateId: id });
      }
      await storage.cmsPageTemplate.delete({ where: { id } });
      note('info', 'Page template deleted', { templateId: id });
      return new Response(null, { status: 204 });
    },
  );
}
