// Templates a site makes from its own pages ("save this page as a
// template"): list them, or capture one from an existing page.

import { z } from 'zod';
import { cmsError } from '../errors';
import { asCmsStorage } from '../storage/as-storage';
import { uniqueViolationColumns } from '../storage/violations';
import { DEFAULT_CUSTOM_TEMPLATE_COLLECTION } from '../templates/custom-template-defaults';
import { getTemplate, listCustomTemplates } from '../templates/registry';
import { captureSlotsAsSections, describeCaptureFailures } from '../templates/template-capture';
import { TEMPLATE_CATEGORIES } from '../templates/types';
import { isMasterView } from '../variations/master-view';
import { guarded, json, refusalRef, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

// The page is named by its id (the dashboard) or by its address (an AI
// asked to "turn /about into a template" knows the address, not the id).
const CaptureTemplateSchema = z.object({
  viewId: z.string().min(1).optional(),
  route: z.string().min(1).optional().transform(value => value?.trim()),
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  category: z.enum(TEMPLATE_CATEGORIES),
  collection: z.string().min(1).max(100).optional(),
}).refine(data => Boolean(data.viewId) !== Boolean(data.route), {
  message: 'Provide exactly one of viewId or route',
  path: ['viewId'],
});

interface SourceView { id: string; route: string; isLocked?: boolean | null; slots: Array<{ slotName: string; component: string }> }

// Capture has its own switch inside the CMS's. It answers 400, not 503:
// the request asks for something this site has not been given, which
// retrying will not change.
function captureSwitchedOff(): Response {
  return json(
    { error: 'Self-service template capture requires the CMS_CUSTOM_TEMPLATES feature', code: 'FEATURE_DISABLED', ref: refusalRef('FEATURE_DISABLED') },
    { status: 400 },
  );
}

export function listSavedTemplates<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      limit: { bucket: 'cms-custom-template-list', kind: 'read' },
      failure: { code: 'CMS_345', message: 'Failed to list custom templates' },
    },
    async ({ access }) =>
      // Each site's list is its own, so nothing between here and the browser may keep a copy.
      json({ items: await listCustomTemplates(access.storage, access.organizationId) }, { headers: { 'Cache-Control': 'private, no-store' } }),
  );
}

export function captureTemplate<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      also: { feature: 'CMS_CUSTOM_TEMPLATES', refusal: captureSwitchedOff },
      limit: { bucket: 'cms-custom-template-capture', kind: 'create' },
      failure: { code: 'CMS_345', message: 'Failed to capture template' },
    },
    async ({ request, access, note }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const refuse = (status: number, code: string, error: string, logged: string, context: Record<string, unknown>, extra: { body?: Record<string, unknown>; log?: Record<string, unknown> } = {}): Response => {
        const refusal = cmsError(code, context);
        note('warn', logged, { ref: refusal.ref, ...extra.log });
        return json({ error, code: refusal.code, ref: refusal.ref, ...extra.body }, { status });
      };

      let body: unknown;
      try {
        body = await request.json();
      } catch (unreadable) {
        // The parser's message can quote the body, so only its kind is logged.
        note('warn', 'Template capture: request body was not JSON', { reason: unreadable instanceof Error ? unreadable.name : typeof unreadable });
        return json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const validation = CaptureTemplateSchema.safeParse(body);
      if (!validation.success) {
        return json({ error: 'Validation failed', details: validation.error.issues }, { status: 400 });
      }
      const { viewId, route, name, description, category, collection } = validation.data;

      // The site is part of the lookup either way, so another site's page
      // is simply not found.
      const include = { slots: { orderBy: { sortOrder: 'asc' } } };
      const view = viewId
        ? await storage.cmsView.findFirst<SourceView>({ where: { id: viewId, organizationId }, include })
        : await storage.cmsView.findFirst<SourceView>({ where: { route, organizationId }, include });
      if (!view) {
        return refuse(404, 'CMS_342', 'Page not found', 'Template capture: source view not found', { viewId, route, organizationId });
      }
      if (isMasterView(view)) {
        return refuse(400, 'CMS_348', 'The master showcase view cannot be captured as a template', 'Template capture: refused master showcase view', { viewId: view.id, route: view.route, organizationId });
      }

      const captured = captureSlotsAsSections(view.slots.map(slot => ({ slotName: slot.slotName, component: slot.component })));
      if (!captured.ok) {
        return refuse(400, 'CMS_343', 'Could not capture this page into a template', 'Template capture: structural self-check failed', { viewId: view.id, organizationId }, {
          body: { failures: describeCaptureFailures(captured.failures) },
          log: { failureCount: captured.failures.length },
        });
      }

      let created: Record<string, unknown>;
      try {
        created = await storage.cmsCustomTemplate.create({
          data: {
            organizationId,
            name,
            description: description ?? null,
            category,
            collection: collection ?? DEFAULT_CUSTOM_TEMPLATE_COLLECTION,
            defaultSections: captured.defaultSections,
            // Nothing can read the colours and fonts a live page renders
            // with, so a reference template's are used and the caller is
            // told so, rather than a guess presented as the page's own.
            defaultTheme: getTemplate('default')?.defaultTheme ?? {},
            sourceRoute: view.route,
            createdBy: access.userId,
          },
        });
      } catch (error) {
        // Only a clash on the name is the caller's to correct.
        if (!uniqueViolationColumns(error)?.includes('name')) throw error;
        return refuse(409, 'CMS_344', 'A custom template with this name already exists', 'Template capture: name conflict', { organizationId, name });
      }

      note('info', 'Custom template captured', {
        templateId: created.id,
        sourceViewId: view.id,
        sourceRoute: view.route,
        sectionCount: captured.defaultSections.length,
      });
      return json(
        { ...created, themeCaptured: false, themeNote: 'Colors/fonts were reused from a reference template, not read from the live page — review and adjust if needed.' },
        { status: 201 },
      );
    },
  );
}
