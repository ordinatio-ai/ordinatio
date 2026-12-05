// Building a page from a list of section and variation names: every name must
// resolve exactly, or nothing is built.

import { z } from 'zod';
import { cmsError } from '../errors';
import { asCmsStorage } from '../storage/as-storage';
import type { CmsStorage } from '../storage/types';
import { uniqueViolationColumns } from '../storage/violations';
import { planPageAssembly, type ResolvedSlot } from '../variations/page-assembly';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsHost } from './host';

const AssembleSchema = z.object({
  title: z.string().min(1).max(300),
  /** Where the page lives; defaults to a slug of the title. */
  route: z.string().min(1).max(500).optional(),
  // Bounded because the request limit caps how often a caller may ask, not
  // how many rows one request makes: without a cap, one request could
  // create thousands of section rows.
  sections: z.array(z.object({ section: z.string().min(1), variationName: z.string().min(1) })).min(1).max(50),
  // Look before leaping: resolve the same plan and answer it, writing nothing.
  dryRun: z.boolean().optional().default(false),
});

/** A page address from a title: lower case, runs of other characters become hyphens. */
export function slugifyRoute(title: string): string {
  const slug = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `/${slug || 'page'}`;
}

/**
 * An address the owner typed, in the same shape a derived one takes, so
 * "Custom Page" and a derived "/custom-page" land alike in the one unique
 * column. An empty result falls back like the derived one, and never lands on
 * the homepage.
 */
export function normalizeExplicitRoute(input: string): string {
  const lower = input.trim().toLowerCase();
  const withSlash = lower.startsWith('/') ? lower : `/${lower}`;
  const cleaned = withSlash
    .replace(/[^a-z0-9/]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/\/+/g, '/')
    .replace(/(.)[-/]+$/, '$1');
  return cleaned === '/' || cleaned === '' ? '/page' : cleaned;
}

// What the preview and the real write both answer for a section; the
// look and words are internal to planning.
function slotEcho(slot: ResolvedSlot) {
  return { sortOrder: slot.sortOrder, sectionType: slot.sectionType, presetId: slot.presetId, variationName: slot.variationName };
}

const routeConflictMessage = (route: string): string => `A page already exists at ${route} — choose a different title or route.`;

type Created = { ok: true; view: unknown } | { ok: false; kind: 'route-conflict' | 'failed'; ref: string };

// The page and its sections are saved together. Only a collision on the
// route is a route conflict; a collision on anything else is a fault of ours
// and must not be reported as the owner's mistake.
async function createAssembledPage(storage: CmsStorage, organizationId: string, route: string, title: string, slots: readonly ResolvedSlot[]): Promise<Created> {
  try {
    const view = await storage.$transaction(async tx => {
      const created = await tx.cmsView.create<{ id: string }>({ data: { route, title, template: 'default', status: 'DRAFT', organizationId } });
      // The page was made one line up for this site, so its id is never a caller's.
      // cms-org-scoping-gate: ok
      await tx.cmsViewSlot.createMany({
        data: slots.map(slot => ({
          viewId: created.id,
          // Unique per page; the position tells apart one section used twice.
          slotName: `${slot.sectionType}-${slot.sortOrder}`,
          component: slot.sectionType,
          presetId: slot.presetId,
          content: slot.words,
          sortOrder: slot.sortOrder,
        })),
      });
      return created;
    });
    return { ok: true, view };
  } catch (error) {
    if (uniqueViolationColumns(error)?.includes('route')) {
      return { ok: false, kind: 'route-conflict', ref: cmsError('CMS_273', { route, organizationId, error }).ref };
    }
    return { ok: false, kind: 'failed', ref: cmsError('CMS_272', { organizationId, error }).ref };
  }
}

export function assemblePage<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_SECTION_PRESETS',
      // Building pages by name is a capability of section variations.
      also: {
        feature: 'CMS_SECTION_VARIATIONS',
        refusal: () => json({ error: 'Service Unavailable', message: 'Page-building-by-name requires CMS_SECTION_VARIATIONS', code: 'FEATURE_DISABLED' }, { status: 503 }),
      },
      failure: { code: 'CMS_272', message: 'Failed to assemble the page' },
    },
    async ({ request, access, note }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;

      // Which limit applies depends on the body: a preview is a read, so a
      // click on "Preview" must not use up the allowance for creating pages.
      // A body that cannot be read cannot say which it is, so it takes the
      // stricter one, like any other refused request.
      const limit = async (preview: boolean): Promise<Response | null> => {
        if (!host.limit) return null;
        const refused: unknown = await host.limit(access as Access, preview ? 'cms-page-assemble-preview' : 'cms-page-assemble', preview ? 'read' : 'create');
        if (refused === null) return null;
        if (refused instanceof Response) return refused;
        throw new TypeError('limit() must return a Response or null');
      };

      let raw: unknown;
      try {
        raw = await request.json();
      } catch {
        const refused = await limit(false);
        return refused ?? json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const refused = await limit(typeof raw === 'object' && raw !== null && (raw as Record<string, unknown>).dryRun === true);
      if (refused) return refused;

      const parsed = AssembleSchema.safeParse(raw);
      if (!parsed.success) return json({ error: 'Validation failed', issues: parsed.error.issues }, { status: 400 });
      const { title, sections, dryRun } = parsed.data;
      const route = parsed.data.route ? normalizeExplicitRoute(parsed.data.route) : slugifyRoute(title);

      // One resolution path for a preview and the real write, so the plan
      // shown and the page built cannot differ. Any name that does not
      // resolve refuses the whole request, with every miss listed, rather
      // than building part of a page or guessing the nearest name.
      const plan = await planPageAssembly(storage, organizationId, sections);
      if (!plan.ok) {
        const unresolved = cmsError('CMS_271', { organizationId, refusals: plan.refusals });
        note('info', "Page assembly refused — unresolved names (confirm-don't-guess)", { ref: unresolved.ref, misses: plan.refusals.length });
        return json({ error: 'Some section or variation names were not found — confirm which you meant before I build the page.', code: 'CMS_271', ref: unresolved.ref, refusals: plan.refusals }, { status: 409 });
      }

      if (dryRun) {
        // The preview also reports whether the address is free, since the
        // real write would refuse it. A page created between preview and
        // confirm is still caught by the write itself.
        const taken = await storage.cmsView.findFirst({ where: { route, organizationId }, select: { id: true } });
        if (taken) {
          const conflict = cmsError('CMS_273', { route, organizationId });
          note('warn', 'Page route conflict on assemble (dry run)', { ref: conflict.ref, pageRoute: route });
          return json({ error: routeConflictMessage(route), code: 'CMS_273', ref: conflict.ref }, { status: 409 });
        }
        return json({ route, title, slots: plan.slots.map(slotEcho) });
      }

      const result = await createAssembledPage(storage, organizationId, route, title, plan.slots);
      if (result.ok) return json({ view: result.view, slots: plan.slots.map(slotEcho) }, { status: 201 });
      if (result.kind === 'route-conflict') {
        note('warn', 'Page route conflict on assemble', { ref: result.ref, pageRoute: route });
        return json({ error: routeConflictMessage(route), code: 'CMS_273', ref: result.ref }, { status: 409 });
      }
      // Every name resolved and the write still failed: a fault, apart from the owner's refusal above.
      note('error', 'Page assembly write failed after resolution', { ref: result.ref });
      return json({ error: 'Failed to assemble the page', code: 'CMS_272', ref: result.ref }, { status: 500 });
    },
  );
}
