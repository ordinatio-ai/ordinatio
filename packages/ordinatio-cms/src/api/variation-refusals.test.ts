import { describe, expect, it } from 'vitest';
import { cmsError } from '../errors';
import { createFileStorage } from '../storage/file/storage';
import { memoryFileStore } from '../storage/file/store';
import { engineRefusal, pagesShowNewLook, unconfirmedBlastRadius, variationEvents, variationNotFound, variationVanished, variationsSwitch } from './variation-refusals';

interface Noted { level: string; message: string; context?: Record<string, unknown>; error?: Error }

function recorder() {
  const notes: Noted[] = [];
  return { notes, note: (level: string, message: string, context?: Record<string, unknown>, error?: Error) => { notes.push({ level, message, context, error }); } };
}

// The engine marks its failures by starting the message with its reference.
function engineFailure(code: string): Error & { ref: string } {
  const failure = cmsError(code, { test: true });
  return Object.assign(new Error(`[${failure.ref}] ${failure.description}`), { ref: failure.ref });
}

// A variation of site-a used on that many of its pages, and on some of another site's.
async function variationOnPages(count: number, otherSitePages = 0) {
  const storage = createFileStorage(memoryFileStore());
  const preset = await storage.cmsSectionPreset.create<{ id: string }>({ data: { sectionType: 'hero', organizationId: 'site-a', name: 'Look', props: {}, sortOrder: 0 } });
  const use = async (organizationId: string, index: number) => {
    const view = await storage.cmsView.create<{ id: string }>({ data: { route: `/${organizationId}-${index}`, title: 'Page', template: 'default', status: 'DRAFT', organizationId } });
    await storage.cmsViewSlot.create({ data: { viewId: view.id, slotName: 'hero', component: 'hero', presetId: preset.id, sortOrder: 0 } });
  };
  for (let index = 0; index < count; index++) await use('site-a', index);
  for (let index = 0; index < otherSitePages; index++) await use('site-b', index);
  return { storage, presetId: preset.id };
}

describe('engineRefusal', () => {
  it.each([
    ['CMS_266', 400, 'Invalid variation look — props must be an object', 'info', 'Variation edit rejected — invalid input'],
    ['CMS_265', 404, 'Variation not found', 'warn', 'Variation vanished mid-write (concurrent delete / cross-org)'],
    ['CMS_262', 409, 'This variation\'s page count changed — re-check the blast radius and confirm again.', 'info', 'Blast radius changed mid-write — acknowledgement no longer matches'],
    ['CMS_263', 409, 'This variation\'s page count changed — re-check the blast radius and confirm again.', 'info', 'Blast radius changed mid-write — acknowledgement no longer matches'],
    ['CMS_264', 500, 'Failed to save variation', 'error', 'Variation version write failed'],
  ])('answers %s with %i, the engine\'s own reference, and one log entry', async (code, status, error, level, logged) => {
    const { notes, note } = recorder();
    const thrown = engineFailure(code);

    const response = engineRefusal(thrown, note as never);

    expect(response?.status).toBe(status);
    expect(await response?.json()).toEqual({ error, code, ref: thrown.ref });
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ level, message: logged });
    expect(notes[0].context?.ref).toBe(thrown.ref);
    expect(notes[0].error).toBe(code === 'CMS_264' ? thrown : undefined);
  });

  it('names which of the two confirmations no longer matches', () => {
    const edit = recorder();
    const remove = recorder();
    engineRefusal(engineFailure('CMS_262'), edit.note as never);
    engineRefusal(engineFailure('CMS_263'), remove.note as never);

    expect(edit.notes[0].context?.code).toBe('CMS_262');
    expect(remove.notes[0].context?.code).toBe('CMS_263');
    expect(edit.notes[0].context?.code).not.toBe(remove.notes[0].context?.code);
  });

  it('leaves any other failure alone, including one that only mentions an engine code', () => {
    const { notes, note } = recorder();

    expect(engineRefusal(new Error('disk gone'), note as never)).toBeNull();
    expect(engineRefusal(new Error('wrapped: [CMS_264-20260101T000000] inner'), note as never)).toBeNull();
    expect(engineRefusal(engineFailure('CMS_270'), note as never)).toBeNull();
    expect(engineRefusal('CMS_264', note as never)).toBeNull();
    expect(notes).toEqual([]);
  });
});

describe('unconfirmedBlastRadius', () => {
  const refusal = { code: 'CMS_262' as const, error: 'Confirm first', logged: 'Refused pending confirmation' };


  it('lets through a variation that no page uses, whatever was confirmed', async () => {
    const { storage, presetId } = await variationOnPages(0);
    const { notes, note } = recorder();

    expect(await unconfirmedBlastRadius(storage, 'site-a', presetId, undefined, refusal, note as never)).toBeNull();
    expect(await unconfirmedBlastRadius(storage, 'site-a', presetId, 5, refusal, note as never)).toBeNull();
    expect(notes).toEqual([]);
  });

  it('lets through only the exact number of this site\'s pages, and refuses with the real pages otherwise', async () => {
    const { storage, presetId } = await variationOnPages(2, 3);
    const { notes, note } = recorder();

    const exact = await unconfirmedBlastRadius(storage, 'site-a', presetId, 2, refusal, note as never);
    const none = await unconfirmedBlastRadius(storage, 'site-a', presetId, undefined, refusal, note as never);
    const wrong = await unconfirmedBlastRadius(storage, 'site-a', presetId, 5, refusal, note as never);
    const body = (await none?.json()) as { error: string; code: string; ref: string; blastRadius: { pageCount: number } };

    expect(exact).toBeNull();
    expect([none?.status, wrong?.status]).toEqual([409, 409]);
    expect(body).toMatchObject({ error: 'Confirm first', code: 'CMS_262', blastRadius: { pageCount: 2 } });
    expect(body.ref).toMatch(/^CMS_262-/);
    expect(notes[0]).toEqual({ level: 'info', message: 'Refused pending confirmation', context: { ref: body.ref, pageCount: 2 }, error: undefined });
    expect(notes).toHaveLength(2);
  });
});

describe('pagesShowNewLook', () => {
  it('reports the whole site once when a page of this site uses the variation, and nothing otherwise', async () => {
    const inUse = await variationOnPages(2, 3);
    const elsewhere = await variationOnPages(0, 3);
    const changes: unknown[] = [];
    const changed = async (change: unknown) => { changes.push(change); };

    await pagesShowNewLook(elsewhere.storage, 'site-a', elsewhere.presetId, changed as never);
    expect(changes).toEqual([]);
    await pagesShowNewLook(inUse.storage, 'site-a', inUse.presetId, changed as never);
    expect(changes).toEqual([{ scope: 'site' }]);
  });

  it('passes on the host\'s failure', async () => {
    const { storage, presetId } = await variationOnPages(1);

    await expect(pagesShowNewLook(storage, 'site-a', presetId, (async () => { throw new Error('cache down'); }) as never)).rejects.toThrow('cache down');
  });
});

describe('the fixed answers', () => {
  it('a variation that is not this site\'s, and one that vanished, are both a 404 under the same code', async () => {
    expect([variationNotFound().status, variationVanished().status]).toEqual([404, 404]);
    expect(await variationNotFound().json()).toEqual({ error: 'Preset not found', code: 'CMS_230' });
    expect(await variationVanished().json()).toEqual({ error: 'Variation not found', code: 'CMS_230' });
  });

  it('the second switch asks for CMS_SECTION_VARIATIONS and answers 503 with the message it was given', async () => {
    const also = variationsSwitch('History needs the switch');
    const response = also.refusal();

    expect(also.feature).toBe('CMS_SECTION_VARIATIONS');
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'Service Unavailable', message: 'History needs the switch', code: 'FEATURE_DISABLED' });
  });

  it('an engine event becomes one info line carrying the event\'s payload', async () => {
    const { notes, note } = recorder();

    await variationEvents(note as never).emitEvent('cms.preset_version_created', { presetId: 'p1', version: 3 });

    expect(notes).toEqual([{ level: 'info', message: 'cms variation event: cms.preset_version_created', context: { presetId: 'p1', version: 3 }, error: undefined }]);
    expect(notes[0].context).not.toHaveProperty('route');
    expect(notes).toHaveLength(1);
  });
});
