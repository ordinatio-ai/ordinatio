import { ModuleError } from '@ordinatio/errors';
import { describe, expect, it } from 'vitest';
import { cmsError } from '../errors';
import { MASTER_LOCKED_MESSAGE } from '../variations/master-view';
import { ViewVanishedError, masterLocked, structureRefusal, touchViewAndLoadSlots } from './slot-support';
import { page } from './slot-test-support';
import { testAccess } from './test-host';

const notes: Array<{ level: string; message: string }> = [];
const note = (level: 'info' | 'warn' | 'error', message: string) => { notes.push({ level, message }); };

describe('masterLocked', () => {
  it('answers 409 with the safe path and a reference, and logs it as a notice', async () => {
    notes.length = 0;

    const response = masterLocked(note, 'v1');
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body).toMatchObject({ error: MASTER_LOCKED_MESSAGE, code: 'CMS_259' });
    expect(body.ref).toMatch(/^CMS_259-/);
    expect(notes.map(entry => entry.level)).toEqual(['info']);
  });
});

describe('structureRefusal', () => {
  it('lets an error that is not a ModuleError through as null', () => {
    expect(structureRefusal(new Error('down'), note, 'reorder', {})).toBeNull();
    expect(structureRefusal('text', note, 'reorder', {})).toBeNull();
  });

  it('keeps another ModuleError\'s own code and status, and reports it as an error', async () => {
    notes.length = 0;
    const failure = new ModuleError(cmsError('CMS_341', { templateId: 't' }));

    const response = structureRefusal(failure, note, 'reorder', { viewId: 'v1' })!;
    const body = await response.json();

    expect(response.status).toBe(failure.httpStatus ?? 500);
    expect(body).toMatchObject({ code: 'CMS_341', ref: failure.ref });
    expect(notes.map(entry => entry.level)).toEqual(['error']);
  });
});

describe('touchViewAndLoadSlots', () => {
  it('stamps the page and returns it with its sections in order', async () => {
    const access = testAccess('site-a');
    const view = await page(access, [['b', 'text-cta'], ['a', 'text-cta']]);

    const result = await access.storage.$transaction(tx => touchViewAndLoadSlots(tx, view.id, 'site-a')) as { slots: Array<{ slotName: string }> };

    expect(result.slots.map(slot => slot.slotName)).toEqual(['b', 'a']);
  });

  it('throws, touching nothing, for a page that is another site\'s or gone', async () => {
    const access = testAccess('site-a');
    const theirs = await page(access, [], { route: '/theirs', organizationId: 'site-b' });
    const before = (await access.storage.cmsView.findFirst<{ updatedAt: Date }>({ where: { id: theirs.id } }))!.updatedAt;

    await expect(access.storage.$transaction(tx => touchViewAndLoadSlots(tx, theirs.id, 'site-a'))).rejects.toBeInstanceOf(ViewVanishedError);
    await expect(access.storage.$transaction(tx => touchViewAndLoadSlots(tx, 'nope', 'site-a'))).rejects.toBeInstanceOf(ViewVanishedError);
    expect((await access.storage.cmsView.findFirst<{ updatedAt: Date }>({ where: { id: theirs.id } }))!.updatedAt).toEqual(before);
  });
});
