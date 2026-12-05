// What the variation handlers share: the second switch they sit behind, the
// answers for failures the engine reports by code, the "this is used on
// other pages, confirm" refusal, and where the engine's events go.

import { cmsError, extractCmsRef, hasCmsRef } from '../errors';
import type { CmsStorage } from '../storage/types';
import { getVariationBlastRadius } from '../variations/variation-blast-radius';
import { json, type HandlerContext, type HandlerSpec } from './guarded';

type Note = HandlerContext['note'];

/** History, revert and editing shared looks have one switch of their own, inside section variations'. */
export function variationsSwitch(message: string): NonNullable<HandlerSpec['also']> {
  return {
    feature: 'CMS_SECTION_VARIATIONS',
    refusal: () => json({ error: 'Service Unavailable', message, code: 'FEATURE_DISABLED' }, { status: 503 }),
  };
}

export const variationNotFound = (): Response => json({ error: 'Preset not found', code: 'CMS_230' }, { status: 404 });

/** The variation existed when the request began and was gone when the engine looked: the same 404 as never having existed. */
export const variationVanished = (): Response => json({ error: 'Variation not found', code: 'CMS_230' }, { status: 404 });

// The engine reports through this; a variation event is a line in the host's log.
export function variationEvents(note: Note) {
  return {
    emitEvent: async (event: string, payload: Record<string, unknown>): Promise<void> => {
      note('info', `cms variation event: ${event}`, payload);
    },
  };
}

/**
 * The answer for a failure the engine raised under one of its own codes, or
 * null when the failure is not one of those. Each keeps the engine's
 * reference, so the caller's report and the engine's log entry match.
 */
export function engineRefusal(error: unknown, note: Note): Response | null {
  const ref = extractCmsRef(error) ?? undefined;
  if (hasCmsRef(error, 'CMS_266')) {
    note('info', 'Variation edit rejected — invalid input', { ref });
    return json({ error: 'Invalid variation look — props must be an object', code: 'CMS_266', ref }, { status: 400 });
  }
  // Reached by an edit; history and revert answer a vanished variation themselves, as a plain 404.
  if (hasCmsRef(error, 'CMS_265')) {
    note('warn', 'Variation vanished mid-write (concurrent delete / cross-org)', { ref });
    return json({ error: 'Variation not found', code: 'CMS_265', ref }, { status: 404 });
  }
  if (hasCmsRef(error, 'CMS_262') || hasCmsRef(error, 'CMS_263')) {
    const code = hasCmsRef(error, 'CMS_262') ? 'CMS_262' : 'CMS_263';
    note('info', 'Blast radius changed mid-write — acknowledgement no longer matches', { ref, code });
    return json({ error: 'This variation\'s page count changed — re-check the blast radius and confirm again.', code, ref }, { status: 409 });
  }
  if (hasCmsRef(error, 'CMS_264')) {
    note('error', 'Variation version write failed', { ref }, error instanceof Error ? error : undefined);
    return json({ error: 'Failed to save variation', code: 'CMS_264', ref }, { status: 500 });
  }
  return null;
}

/**
 * A variation in use changes every page that uses it, so the caller must
 * say how many pages they expect to change. Null when it is in use nowhere
 * or the number matches; otherwise the refusal, carrying the real pages.
 */
export async function unconfirmedBlastRadius(
  storage: CmsStorage,
  organizationId: string,
  presetId: string,
  confirmed: number | undefined,
  refusal: { code: 'CMS_262' | 'CMS_263'; error: string; logged: string },
  note: Note,
): Promise<Response | null> {
  const blast = await getVariationBlastRadius(storage, organizationId, presetId);
  if (blast.pageCount < 1 || confirmed === blast.pageCount) return null;
  const refused = cmsError(refusal.code, { presetId, organizationId, pageCount: blast.pageCount });
  note('info', refusal.logged, { ref: refused.ref, pageCount: blast.pageCount });
  return json({ error: refusal.error, code: refusal.code, ref: refused.ref, blastRadius: blast }, { status: 409 });
}

/**
 * A variation's look is drawn into every page that uses it, so a new look
 * changes those pages. The host is told once, and only when a page uses the
 * variation; one that no page uses changes nothing a visitor sees.
 */
export async function pagesShowNewLook(
  storage: CmsStorage,
  organizationId: string,
  presetId: string,
  changed: HandlerContext['changed'],
): Promise<void> {
  // Counted after the write, so a page linked while the request ran is included.
  const blast = await getVariationBlastRadius(storage, organizationId, presetId);
  if (blast.pageCount >= 1) await changed({ scope: 'site' });
}
