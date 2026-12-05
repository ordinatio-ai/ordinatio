// A site's pages: list them, or create one from a template.

import { z } from 'zod';
import { cmsError } from '../errors';
import { asCmsStorage } from '../storage/as-storage';
import { uniqueViolationColumns } from '../storage/violations';
import { resolveTemplateCandidates } from '../templates/registry';
import { VERIFICATION_STATES } from '../types';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

const SECTIONS_IN_ORDER = { slots: { orderBy: { sortOrder: 'asc' } } };

const CreateViewSchema = z.object({
  title: z.string().min(1).max(300),
  // "/" alone is the home page. Every other address starts with a slash and a
  // letter or digit.
  route: z.string().min(1).max(500)
    .regex(/^(\/|\/[a-z0-9][a-z0-9-/]*)$/, 'Route must start with / and contain only lowercase letters, numbers, hyphens, and slashes')
    // Two pages clash only when their addresses are the same text, so two
    // spellings of one address ("/about" and "/about/") must not both be storable.
    .refine(route => route === '/' || (!route.endsWith('/') && !route.endsWith('-') && !route.includes('//')), 'Route must not contain empty segments or end with a slash or hyphen'),
  description: z.string().max(2000).optional(),
  template: z.string().min(1).max(100),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

function addressTaken(context: Record<string, unknown>): { ref: string; response: Response } {
  const conflict = cmsError('CMS_246', context);
  return { ref: conflict.ref, response: json({ error: 'A page with this route already exists', code: 'CMS_246', ref: conflict.ref }, { status: 409 }) };
}

export function listViews<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    { feature: 'CMS_ENABLED', failure: { code: 'CMS_VIEW_LIST', message: 'Failed to list pages' } },
    async ({ request, access }) => {
      const storage = asCmsStorage(access.storage);
      const query = new URL(request.url).searchParams;
      const status = query.get('status') || undefined;
      // Checked here so an unknown status is the caller's mistake (400), not
      // a storage failure. Compared against the list itself: a lookup on an
      // object would accept names every object carries, such as "toString".
      if (status && !(VERIFICATION_STATES as readonly string[]).includes(status)) {
        return json({ error: 'Invalid status filter', validValues: [...VERIFICATION_STATES] }, { status: 400 });
      }
      const where: Record<string, unknown> = { organizationId: access.organizationId };
      if (status) where.status = status;
      // An address nobody has is an empty list, not an error.
      const route = query.get('route');
      if (route) where.route = route;

      const items = await storage.cmsView.findMany({ where, orderBy: { updatedAt: 'desc' }, include: SECTIONS_IN_ORDER });
      return json({ items, total: items.length });
    },
  );
}

export function createView<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      limit: { bucket: 'cms-view-create', kind: 'create' },
      failure: { code: 'CMS_VIEW_CREATE', message: 'Failed to create page' },
    },
    async ({ request, access, note }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const validation = CreateViewSchema.safeParse(await request.json());
      if (!validation.success) {
        return json({ error: 'Validation failed', details: validation.error.issues }, { status: 400 });
      }
      const { title, route, description, template, metadata } = validation.data;

      // An address is unique within a site, not across sites.
      const existing = await storage.cmsView.findFirst({ where: { route, organizationId } });
      if (existing) return addressTaken({ route, organizationId }).response;

      // A misspelt template would otherwise create a page with no sections.
      const candidates = await resolveTemplateCandidates(storage, organizationId);
      const chosen = candidates.find(candidate => candidate.id === template);
      if (!chosen) {
        return json(
          { error: 'Unknown template', code: 'CMS_VIEW_TEMPLATE_UNKNOWN', validValues: candidates.map(candidate => candidate.id) },
          { status: 400 },
        );
      }

      let view: { id: string };
      try {
        view = await storage.cmsView.create<{ id: string }>({
          data: {
            title,
            route,
            description: description ?? null,
            template,
            status: 'DRAFT',
            // Left out when absent: Postgres storage refuses an explicit null here.
            metadata: metadata !== undefined ? metadata : undefined,
            organizationId,
            slots: {
              create: chosen.defaultSections.map((section, index) => ({
                slotName: section.slotName,
                component: section.component,
                dataSource: section.expectedDataSource !== 'none' ? { type: section.expectedDataSource, config: {} } : undefined,
                props: undefined,
                sortOrder: index,
              })),
            },
          },
          include: SECTIONS_IN_ORDER,
        });
      } catch (error) {
        // Two requests can pass the check above together; the storage's own
        // rule then refuses the second. Only a clash on the address means
        // that: sections have a uniqueness rule too, and calling that an
        // address conflict would hide a real defect.
        if (!uniqueViolationColumns(error)?.includes('route')) throw error;
        const conflict = addressTaken({ route, organizationId });
        note('warn', 'CMS view route conflict', { ref: conflict.ref });
        return conflict.response;
      }

      note('info', 'CMS view created', { viewId: view.id, template, pageRoute: route });
      return json(view, { status: 201 });
    },
  );
}
