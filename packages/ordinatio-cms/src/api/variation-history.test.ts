import { afterEach, describe, expect, it, vi } from 'vitest';
import '../index';
import { cmsError } from '../errors';
import { SECTION_LOOK_WORDS } from '../templates/look-words';
import { listSections } from '../templates/sections/types';
import { createPresetVersion } from '../variations/variation-versions';
import { listVariationHistory, revertVariation } from './variation-history';
import { createVariation } from './variations';
import { testAccess, testHost, testLogger } from './test-host';
import type { CmsAccess, CmsContentChange } from './host';
import * as revertEngine from '../variations/variation-revert';

// The real engine, wrapped so one test can make its next call fail the way the engine itself reports failures.
vi.mock('../variations/variation-revert', async importOriginal => {
  const actual = await importOriginal<typeof import('../variations/variation-revert')>();
  return { ...actual, revertPresetToVersion: vi.fn(actual.revertPresetToVersion) };
});
const engineFailsOnce = (thrown: unknown) => vi.mocked(revertEngine.revertPresetToVersion).mockRejectedValueOnce(thrown);

interface Variation { id: string; props: Record<string, unknown>; currentVersionId: string }
interface Summary { id: string; version: number; changedBy: string | null; changeNote: string | null; isCurrent: boolean }

const [first, second] = listSections();
const lookKey = SECTION_LOOK_WORDS[first.id].look[0];
const base = (type: string, id: string) => `https://example.test/api/cms/sections/${type}/${id}`;
const history = (access: CmsAccess, type: string, presetId: string, extra = {}) =>
  listVariationHistory(testHost(access, extra))(new Request(`${base(type, presetId)}/history`), { type, presetId });
const revert = (access: CmsAccess, type: string, presetId: string, body: unknown, extra = {}) =>
  revertVariation(testHost(access, extra))(
    new Request(`${base(type, presetId)}/revert`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }),
    { type, presetId },
  );

// A variation whose look was edited once: version 1 is "first", version 2 (current) is "second".
async function editedVariation(access: CmsAccess): Promise<Variation> {
  const response = await createVariation(testHost(access))(
    new Request(base(first.id, ''), { method: 'POST', body: JSON.stringify({ props: { [lookKey]: 'first' } }) }),
    { type: first.id },
  );
  const variation = (await response.json()) as Variation;
  await createPresetVersion(access.storage, access.organizationId, variation.id, {
    versionProps: { [lookKey]: 'second' }, presetProps: { [lookKey]: 'second' }, changedBy: 'editor-2', changeNote: 'Second look',
  });
  return variation;
}

// Put the variation on `count` pages of the site.
async function useOnPages(access: CmsAccess, presetId: string, count: number): Promise<void> {
  for (let index = 0; index < count; index++) {
    const view = await access.storage.cmsView.create<{ id: string }>({
      data: { route: `/page-${index}`, title: `Page ${index}`, template: 'default', status: 'DRAFT', organizationId: access.organizationId },
    });
    await access.storage.cmsViewSlot.create({ data: { viewId: view.id, slotName: 'hero', component: first.id, presetId, sortOrder: 0 } });
  }
}

const current = async (access: CmsAccess, id: string) =>
  access.storage.cmsSectionPreset.findFirst<Variation>({ where: { id, organizationId: access.organizationId } });
// The engine marks its failures by starting the message with its reference.
function engineFailure(code: string): Error & { ref: string } {
  const failure = cmsError(code, { test: true });
  return Object.assign(new Error(`[${failure.ref}] ${failure.description}`), { ref: failure.ref });
}

describe('listVariationHistory', () => {
  it('lists the variation\'s versions newest first, with the current one marked', async () => {
    const access = testAccess('site-a');
    const variation = await editedVariation(access);

    const response = await history(access, first.id, variation.id);
    const body = (await response.json()) as { versions: Summary[] };

    expect(response.status).toBe(200);
    expect(body.versions.map(version => [version.version, version.isCurrent, version.changeNote, version.changedBy])).toEqual([
      [2, true, 'Second look', 'editor-2'], [1, false, 'Variation created', 'editor-1'],
    ]);
    expect(Object.keys(body)).toEqual(['versions']);
  });

  it('answers 404 with CMS_230 for another site\'s variation, the wrong section, an unknown id, or no id', async () => {
    const access = testAccess('site-a');
    const variation = await editedVariation(access);

    const foreign = await history({ ...access, organizationId: 'site-b' }, first.id, variation.id);
    const wrongSection = await history(access, second.id, variation.id);
    const unknown = await history(access, first.id, 'no-such-variation');
    const missing = await listVariationHistory(testHost(access))(new Request(`${base(first.id, 'x')}/history`), { type: first.id });

    expect([foreign.status, wrongSection.status, unknown.status, missing.status]).toEqual([404, 404, 404, 404]);
    expect(await missing.json()).toEqual({ error: 'Preset not found', code: 'CMS_230' });
    expect(await foreign.json()).toEqual({ error: 'Preset not found', code: 'CMS_230' });
    expect(await wrongSection.json()).toEqual({ error: 'Preset not found', code: 'CMS_230' });
  });

  it('answers the same 404 when the variation is deleted between the check and the listing', async () => {
    const access = testAccess('site-a');
    const variation = await editedVariation(access);
    const gone = { ...access, storage: { ...access.storage, cmsSectionPreset: { ...access.storage.cmsSectionPreset, findFirst: vi.fn().mockResolvedValueOnce({ id: variation.id }).mockResolvedValue(null) } } };

    const viaEngine = await history(gone, first.id, variation.id);
    const body = await viaEngine.json();

    expect(viaEngine.status).toBe(404);
    expect(body).toEqual({ error: 'Variation not found', code: 'CMS_230' });
    expect(gone.storage.cmsSectionPreset.findFirst).toHaveBeenCalledTimes(2);
  });

  it('sits behind both switches and then the read limit, and reports a failure under CMS_232', async () => {
    const access = testAccess('site-a');
    const variation = await editedVariation(access);
    const limit = vi.fn(async () => new Response(null, { status: 429 }));
    const log = testLogger();
    const broken = { ...access, storage: { ...access.storage, cmsSectionPresetVersion: { ...access.storage.cmsSectionPresetVersion, findMany: () => Promise.reject(new Error('disk gone')) } } };

    const presetsOff = await history(access, first.id, variation.id, { limit, isEnabled: (feature: string) => feature !== 'CMS_SECTION_PRESETS' });
    const variationsOff = await history(access, first.id, variation.id, { limit, isEnabled: (feature: string) => feature !== 'CMS_SECTION_VARIATIONS' });
    const limited = await history(access, first.id, variation.id, { limit });
    const failed = await history(broken, first.id, variation.id, { log });
    const body = (await failed.json()) as { error: string; code: string; ref: string };

    expect((await presetsOff.json()).message).toBe("Feature 'CMS_SECTION_PRESETS' is currently disabled");
    expect([variationsOff.status, await variationsOff.json()]).toEqual([503, { error: 'Service Unavailable', message: 'Variation version history requires CMS_SECTION_VARIATIONS', code: 'FEATURE_DISABLED' }]);
    expect(limited.status).toBe(429);
    expect(limit.mock.calls).toEqual([[access, 'cms-variation-history', 'read']]);
    expect(failed.status).toBe(500);
    expect(body).toMatchObject({ error: 'Failed to load version history', code: 'CMS_232' });
    expect(log.errors[0].context).toMatchObject({ ref: body.ref, error: 'disk gone' });
  });
});

describe('revertVariation', () => {
  afterEach(async () => {
    // A failure queued by a test that never reached the engine must not reach the next test.
    const actual = await vi.importActual<typeof import('../variations/variation-revert')>('../variations/variation-revert');
    vi.mocked(revertEngine.revertPresetToVersion).mockReset().mockImplementation(actual.revertPresetToVersion);
  });

  it('makes an earlier look current again as a new version, and returns that version', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const variation = await editedVariation(access);

    const response = await revert(access, first.id, variation.id, { targetVersion: 1 }, { log });
    const body = (await response.json()) as { version: { id: string; version: number; props: Record<string, unknown>; changedBy: string } };
    const after = await current(access, variation.id);
    const versions = ((await (await history(access, first.id, variation.id)).json()) as { versions: Summary[] }).versions;

    expect(response.status).toBe(200);
    expect(body.version).toMatchObject({ version: 3, props: { [lookKey]: 'first' }, changedBy: 'editor-1' });
    expect(after).toMatchObject({ currentVersionId: body.version.id, props: { [lookKey]: 'first' } });
    expect(versions.map(version => [version.version, version.isCurrent])).toEqual([[3, true], [2, false], [1, false]]);
    expect(log.notes.map(entry => [entry.level, entry.message])).toEqual([['info', 'cms variation event: cms.preset_version_created']]);
    expect(log.notes[0].context).toMatchObject({ route: `POST /api/cms/sections/${first.id}/${variation.id}/revert` });
  });

  it('refuses a variation in use on pages until the caller confirms how many pages will change', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const variation = await editedVariation(access);
    await useOnPages(access, variation.id, 2);

    const unconfirmed = await revert(access, first.id, variation.id, { targetVersion: 1 }, { log });
    const body = (await unconfirmed.json()) as { error: string; code: string; ref: string; blastRadius: { pageCount: number; slotCount: number } };
    const wrongCount = await revert(access, first.id, variation.id, { targetVersion: 1, confirmBlastRadius: 1 });
    const unchanged = await current(access, variation.id);
    const confirmed = await revert(access, first.id, variation.id, { targetVersion: 1, confirmBlastRadius: 2 });

    expect([unconfirmed.status, wrongCount.status]).toEqual([409, 409]);
    expect(body).toMatchObject({ error: 'This variation is used on other pages — confirm the blast radius to revert all of them.', code: 'CMS_262', blastRadius: { pageCount: 2 } });
    expect(log.notes).toEqual([{ level: 'info', message: 'Shared-variation revert refused pending blast-radius confirmation', context: { route: `POST /api/cms/sections/${first.id}/${variation.id}/revert`, ref: body.ref, pageCount: 2 } }]);
    expect(unchanged?.props).toEqual({ [lookKey]: 'second' });
    expect(confirmed.status).toBe(200);
    expect((await current(access, variation.id))?.props).toEqual({ [lookKey]: 'first' });
  });

  it('is still refused when a page starts using the variation after the check and before the write', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const variation = await editedVariation(access);
    await useOnPages(access, variation.id, 1);
    // The first count sees no pages, as if the page were linked a moment later; every later count is the truth.
    let counts = 0;
    const racing = {
      ...access,
      storage: {
        ...access.storage,
        cmsViewSlot: { ...access.storage.cmsViewSlot, findMany: (args: never) => ((counts += 1) === 1 ? Promise.resolve([]) : access.storage.cmsViewSlot.findMany(args)) },
      },
    };

    const response = await revert(racing as CmsAccess, first.id, variation.id, { targetVersion: 1 }, { log });
    const body = (await response.json()) as { error: string; code: string; ref: string };

    expect(counts).toBe(1);
    expect(response.status).toBe(409);
    expect(body).toMatchObject({ error: 'This variation\'s page count changed — re-check the blast radius and confirm again.', code: 'CMS_262' });
    expect(log.notes.map(entry => entry.message)).toEqual(['Blast radius changed mid-write — acknowledgement no longer matches']);
    expect((await current(access, variation.id))?.props).toEqual({ [lookKey]: 'second' });
  });

  it('gives the engine only the version, the confirmed count and the signed-in user, whatever else the request carries', async () => {
    const access = testAccess('site-a');
    const variation = await editedVariation(access);
    await useOnPages(access, variation.id, 2);

    const response = await revert(access, first.id, variation.id, {
      targetVersion: 1, confirmBlastRadius: 2, changedBy: 'someone-else', enforceBlastRadius: false, acknowledgedBlastRadius: 99, organizationId: 'site-b',
    });
    const stringCount = await revert(access, first.id, variation.id, { targetVersion: 1, confirmBlastRadius: '2' });
    const engineCall = vi.mocked(revertEngine.revertPresetToVersion).mock.calls[0];

    expect(response.status).toBe(200);
    expect(stringCount.status).toBe(400);
    expect(vi.mocked(revertEngine.revertPresetToVersion)).toHaveBeenCalledTimes(1);
    expect(engineCall.slice(1, 4)).toStrictEqual(['site-a', variation.id, { targetVersion: 1, acknowledgedBlastRadius: 2, enforceBlastRadius: true, changedBy: 'editor-1' }]);
  });

  it('answers 404 with CMS_270 for a version that does not exist, keeping the engine\'s reference', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const variation = await editedVariation(access);

    const response = await revert(access, first.id, variation.id, { targetVersion: 9 }, { log });
    const body = (await response.json()) as { error: string; code: string; ref: string };

    expect(response.status).toBe(404);
    expect(body).toMatchObject({ error: 'That version no longer exists — pick one from the history list.', code: 'CMS_270' });
    expect(body.ref).toMatch(/^CMS_270-/);
    expect(log.notes).toEqual([{ level: 'info', message: 'Revert target version not found', context: { route: `POST /api/cms/sections/${first.id}/${variation.id}/revert`, ref: body.ref } }]);
    expect((await current(access, variation.id))?.props).toEqual({ [lookKey]: 'second' });
  });

  it('answers 404 with CMS_230 for another site\'s variation, the wrong section or an unknown id, before reading the body', async () => {
    const access = testAccess('site-a');
    const variation = await editedVariation(access);

    const foreign = await revert({ ...access, organizationId: 'site-b' }, first.id, variation.id, 'this is not json');
    const wrongSection = await revert(access, second.id, variation.id, { targetVersion: 1 });
    const unknown = await revert(access, first.id, 'no-such-variation', { targetVersion: 1 });

    expect([foreign.status, wrongSection.status, unknown.status]).toEqual([404, 404, 404]);
    expect(await foreign.json()).toEqual({ error: 'Preset not found', code: 'CMS_230' });
    expect((await current(access, variation.id))?.props).toEqual({ [lookKey]: 'second' });
  });

  it('answers 400 for a body that is not JSON or does not name a real version number', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const variation = await editedVariation(access);

    const notJson = await revert(access, first.id, variation.id, 'this is not json', { log });
    const missing = await revert(access, first.id, variation.id, {});
    const zero = await revert(access, first.id, variation.id, { targetVersion: 0 });
    const fraction = await revert(access, first.id, variation.id, { targetVersion: 1.5 });
    const negativeConfirm = await revert(access, first.id, variation.id, { targetVersion: 1, confirmBlastRadius: -1 });
    const answer = (await missing.json()) as { error: string; issues: Array<{ path: string[] }> };

    expect([notJson.status, missing.status, zero.status, fraction.status, negativeConfirm.status]).toEqual([400, 400, 400, 400, 400]);
    expect(await notJson.json()).toEqual({ error: 'Invalid JSON body' });
    expect(log.notes).toEqual([{ level: 'warn', message: 'Variation revert: request body was not JSON', context: { route: `POST /api/cms/sections/${first.id}/${variation.id}/revert`, reason: 'SyntaxError' } }]);
    expect(answer).toMatchObject({ error: 'Validation failed' });
    expect(answer.issues[0].path).toEqual(['targetVersion']);
    expect((await current(access, variation.id))?.props).toEqual({ [lookKey]: 'second' });
  });

  it.each([
    ['CMS_265', 404, { error: 'Variation not found', code: 'CMS_230' }, []],
    ['CMS_262', 409, { error: 'This variation\'s page count changed — re-check the blast radius and confirm again.', code: 'CMS_262' }, [['info', 'Blast radius changed mid-write — acknowledgement no longer matches']]],
    ['CMS_266', 400, { error: 'Invalid variation look — props must be an object', code: 'CMS_266' }, [['info', 'Variation edit rejected — invalid input']]],
    ['CMS_264', 500, { error: 'Failed to save variation', code: 'CMS_264' }, []],
  ])('answers an engine failure %s with %i and its own wording', async (code, status, expected, notes) => {
    const access = testAccess('site-a');
    const log = testLogger();
    const variation = await editedVariation(access);
    const thrown = engineFailure(code);
    engineFailsOnce(thrown);

    const response = await revert(access, first.id, variation.id, { targetVersion: 1 }, { log });
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(status);
    expect(body).toMatchObject(expected);
    // A vanished variation is answered like one that never existed, with no reference; the rest keep the engine's.
    expect(Object.keys(body).sort()).toEqual(code === 'CMS_265' ? ['code', 'error'] : ['code', 'error', 'ref']);
    expect(body.ref).toBe(code === 'CMS_265' ? undefined : thrown.ref);
    expect(log.notes.map(entry => [entry.level, entry.message])).toEqual(notes);
    expect(log.errors.map(entry => entry.message)).toEqual(code === 'CMS_264' ? ['Variation version write failed'] : []);
  });

  it('sits behind both switches and then the update limit, and reports any other failure under CMS_232', async () => {
    const access = testAccess('site-a');
    const variation = await editedVariation(access);
    const limit = vi.fn(async () => new Response(null, { status: 429 }));
    const log = testLogger();

    const presetsOff = await revert(access, first.id, variation.id, { targetVersion: 1 }, { limit, isEnabled: (feature: string) => feature !== 'CMS_SECTION_PRESETS' });
    const variationsOff = await revert(access, first.id, variation.id, { targetVersion: 1 }, { limit, isEnabled: (feature: string) => feature !== 'CMS_SECTION_VARIATIONS' });
    const limited = await revert(access, first.id, variation.id, { targetVersion: 1 }, { limit });
    engineFailsOnce(new Error('disk gone'));
    const failed = await revert(access, first.id, variation.id, { targetVersion: 1 }, { log });
    const body = (await failed.json()) as { error: string; code: string; ref: string };

    expect((await presetsOff.json()).message).toBe("Feature 'CMS_SECTION_PRESETS' is currently disabled");
    expect([variationsOff.status, await variationsOff.json()]).toEqual([503, { error: 'Service Unavailable', message: 'Variation revert requires CMS_SECTION_VARIATIONS', code: 'FEATURE_DISABLED' }]);
    expect(limited.status).toBe(429);
    expect(limit.mock.calls).toEqual([[access, 'cms-variation-revert', 'update']]);
    expect(failed.status).toBe(500);
    expect(body).toMatchObject({ error: 'Failed to revert variation', code: 'CMS_232' });
    expect(log.errors[0].context).toMatchObject({ ref: body.ref, error: 'disk gone' });
    expect(vi.mocked(revertEngine.revertPresetToVersion)).toHaveBeenCalledTimes(1);
    expect((await current(access, variation.id))?.props).toEqual({ [lookKey]: 'second' });
  });

  it('reports a write the engine could not complete as the engine does, and changes nothing', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const variation = await editedVariation(access);
    const broken = { ...access, storage: { ...access.storage, $transaction: () => Promise.reject(new Error('disk gone')) } };

    const response = await revert(broken as CmsAccess, first.id, variation.id, { targetVersion: 1 }, { log });
    const body = (await response.json()) as { error: string; code: string; ref: string };

    expect(response.status).toBe(500);
    expect(body).toMatchObject({ error: 'Failed to save variation', code: 'CMS_264' });
    expect(log.errors.map(entry => [entry.message, entry.context?.ref])).toEqual([['Variation version write failed', body.ref]]);
    expect((await current(access, variation.id))?.props).toEqual({ [lookKey]: 'second' });
  });
});

describe('what a revert tells the host changed', () => {
  it('the whole site, once, after the earlier look is current, when pages use the variation', async () => {
    const access = testAccess('site-a');
    const variation = await editedVariation(access);
    await useOnPages(access, variation.id, 2);
    const changes: Array<{ change: CmsContentChange; lookAlready: unknown; site: string }> = [];
    const contentChanged = vi.fn(async (who: CmsAccess, change: CmsContentChange) => {
      changes.push({ change, lookAlready: (await current(access, variation.id))?.props[lookKey], site: who.organizationId });
    });

    const response = await revert(access, first.id, variation.id, { targetVersion: 1, confirmBlastRadius: 2 }, { contentChanged });

    expect(response.status).toBe(200);
    expect(changes).toEqual([{ change: { scope: 'site' }, lookAlready: 'first', site: 'site-a' }]);
  });

  it('nothing, when no page uses the variation, the revert was refused or failed, or the history was only read', async () => {
    const access = testAccess('site-a');
    const unused = await editedVariation(access);
    const used = await editedVariation(access);
    await useOnPages(access, used.id, 2);
    const contentChanged = vi.fn();

    const reverted = await revert(access, first.id, unused.id, { targetVersion: 1 }, { contentChanged });
    const refused = await revert(access, first.id, used.id, { targetVersion: 1 }, { contentChanged });
    const noSuchVersion = await revert(access, first.id, used.id, { targetVersion: 9, confirmBlastRadius: 2 }, { contentChanged });
    engineFailsOnce(engineFailure('CMS_264'));
    const failed = await revert(access, first.id, used.id, { targetVersion: 1, confirmBlastRadius: 2 }, { contentChanged });
    const read = await history(access, first.id, used.id, { contentChanged });

    expect([reverted.status, refused.status, noSuchVersion.status, failed.status, read.status]).toEqual([200, 409, 404, 500, 200]);
    expect(contentChanged).not.toHaveBeenCalled();
  });
});
