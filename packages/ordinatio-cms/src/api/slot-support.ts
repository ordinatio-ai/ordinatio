// What adding, reordering and removing a page's sections have in common.

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../errors';
import type { CmsStorageTables } from '../storage/types';
import { MASTER_LOCKED_MESSAGE } from '../variations/master-view';
import { json, type HandlerContext } from './guarded';

/** A section named in the request is not on this page. */
export class SlotNotInViewError extends Error {
  constructor(readonly slotId: string) {
    super(`Slot ${slotId} does not belong to this view`);
    this.name = 'SlotNotInViewError';
  }
}

/** The page stopped being this site's between the check and the write. */
export class ViewVanishedError extends Error {
  constructor(readonly viewId: string) {
    super(`View ${viewId} vanished between validation and the write`);
    this.name = 'ViewVanishedError';
  }
}

/** The locked page refuses every edit, with a pointer to the safe path. */
export function masterLocked(note: HandlerContext['note'], viewId: string): Response {
  const locked = cmsError('CMS_259');
  note('info', 'CMS master edit refused — the master is locked', { viewId, ref: locked.ref });
  return json({ error: MASTER_LOCKED_MESSAGE, code: 'CMS_259', ref: locked.ref }, { status: 409 });
}

export function pageNotFound(viewId: string, organizationId: string, verb: string): Response {
  const missing = cmsError('CMS_VIEW_NOT_FOUND', { viewId, organizationId, verb });
  return json({ error: 'Page not found', code: 'CMS_VIEW_NOT_FOUND', ref: missing.ref }, { status: 404 });
}

export function sectionNotFound(note: HandlerContext['note'], error: SlotNotInViewError, viewId: string, organizationId: string, what: string): Response {
  const missing = cmsError('CMS_VIEW_SLOT_NOT_FOUND', { slotId: error.slotId, viewId, organizationId });
  note('warn', `CMS ${what} rejected — slot not in view`, { slotId: error.slotId, code: 'CMS_VIEW_SLOT_NOT_FOUND', ref: missing.ref });
  return json({ error: 'Slot not found', code: 'CMS_VIEW_SLOT_NOT_FOUND', ref: missing.ref }, { status: 404 });
}

/**
 * The answer for an error the structural guard or the template lookup threw:
 * 409 with the violations when the edit would break the page's template, the
 * error's own code and status for any other ModuleError, and null for
 * anything else, which the caller lets through as an unexpected failure.
 */
export function structureRefusal(error: unknown, note: HandlerContext['note'], what: string, context: Record<string, unknown>): Response | null {
  if (!(error instanceof ModuleError)) return null;
  if (error.code === 'CMS_346') {
    const violations = Array.isArray(error.context.violations) ? error.context.violations : undefined;
    note('warn', `CMS ${what} refused — would break the page's required template structure`, { ...context, code: error.code, ref: error.ref });
    return json({ error: error.message, code: error.code, ref: error.ref, violations }, { status: 409 });
  }
  note('error', `CMS ${what} failed with an unexpected ModuleError`, { ...context, code: error.code, ref: error.ref }, error);
  return json({ error: error.message, code: error.code, ref: error.ref }, { status: error.httpStatus ?? 500 });
}

/**
 * Last step of every edit, inside its transaction: stamps the page as
 * changed and returns it with its sections in order. Names the site itself,
 * so the page is never touched on the strength of an earlier lookup.
 */
export async function touchViewAndLoadSlots(tx: CmsStorageTables, viewId: string, organizationId: string): Promise<unknown> {
  const touched = await tx.cmsView.updateMany({ where: { id: viewId, organizationId }, data: { updatedAt: new Date() } });
  if (touched.count === 0) throw new ViewVanishedError(viewId);
  const view = await tx.cmsView.findFirst({ where: { id: viewId, organizationId }, include: { slots: { orderBy: { sortOrder: 'asc' } } } });
  if (!view) throw new ViewVanishedError(viewId);
  return view;
}
