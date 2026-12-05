import { afterEach, describe, expect, it, vi } from 'vitest';
import '../index';
import { cmsError } from '../errors';
import { SECTION_LOOK_WORDS, splitLookWords } from '../templates/look-words';
import { listSections } from '../templates/sections/types';
import * as deleteEngine from '../variations/variation-delete';
import * as versionEngine from '../variations/variation-versions';
import { readVariationBlastRadius, removeVariation, updateVariation } from './variation-detail';
import { createVariation } from './variations';
import { testAccess, testHost, testLogger } from './test-host';
import type { CmsAccess, CmsContentChange } from './host';

// The real engines, wrapped so a test can read what they were given or make one call fail as the engine reports failures.
vi.mock('../variations/variation-versions', async importOriginal => {
  const actual = await importOriginal<typeof import('../variations/variation-versions')>();
  return { ...actual, createPresetVersion: vi.fn(actual.createPresetVersion) };
});
vi.mock('../variations/variation-delete', async importOriginal => {
  const actual = await importOriginal<typeof import('../variations/variation-delete')>();
  return { ...actual, inlineAndDeleteVariation: vi.fn(actual.inlineAndDeleteVariation) };
});
const versionWrite = () => vi.mocked(versionEngine.createPresetVersion);
const deletion = () => vi.mocked(deleteEngine.inlineAndDeleteVariation);

afterEach(async () => {
  // A failure queued by a test that never reached the engine must not reach the next test.
  const versions = await vi.importActual<typeof import('../variations/variation-versions')>('../variations/variation-versions');
  const deletes = await vi.importActual<typeof import('../variations/variation-delete')>('../variations/variation-delete');
  versionWrite().mockReset().mockImplementation(versions.createPresetVersion);
  deletion().mockReset().mockImplementation(deletes.inlineAndDeleteVariation);
});

interface Variation { id: string; name: string; description: string | null; sortOrder: number; props: Record<string, unknown>; currentVersionId: string }
interface Version { version: number; props: Record<string, unknown>; changedBy: string | null; changeNote: string | null }

const [first, second] = listSections();
const lookKey = SECTION_LOOK_WORDS[first.id].look[0];
const address = (type: string, id: string, query = '') => `https://example.test/api/cms/sections/${type}/${id}${query}`;
const blastRadius = (access: CmsAccess, type: string, presetId: string, extra = {}) =>
  readVariationBlastRadius(testHost(access, extra))(new Request(address(type, presetId)), { type, presetId });
const update = (access: CmsAccess, type: string, presetId: string, body: unknown, extra = {}) =>
  updateVariation(testHost(access, extra))(
    new Request(address(type, presetId), { method: 'PATCH', body: typeof body === 'string' ? body : JSON.stringify(body) }),
    { type, presetId },
  );
const remove = (access: CmsAccess, type: string, presetId: string, query = '', extra = {}) =>
  removeVariation(testHost(access, extra))(new Request(address(type, presetId, query), { method: 'DELETE' }), { type, presetId });

async function variation(access: CmsAccess, look = 'first'): Promise<Variation> {
  const response = await createVariation(testHost(access))(
    new Request(address(first.id, ''), { method: 'POST', body: JSON.stringify({ props: { [lookKey]: look } }) }),
    { type: first.id },
  );
  return (await response.json()) as Variation;
}

// Put the variation on `count` pages of the site, each with words of its own.
async function useOnPages(access: CmsAccess, presetId: string, count: number): Promise<string[]> {
  const slots: string[] = [];
  for (let index = 0; index < count; index++) {
    const view = await access.storage.cmsView.create<{ id: string }>({
      data: { route: `/${access.organizationId}-${index}`, title: `Page ${index}`, template: 'default', status: 'DRAFT', organizationId: access.organizationId },
    });
    const slot = await access.storage.cmsViewSlot.create<{ id: string }>({
      data: { viewId: view.id, slotName: 'hero', component: first.id, presetId, props: {}, sortOrder: 0 },
    });
    slots.push(slot.id);
  }
  return slots;
}

const current = (access: CmsAccess, id: string) => access.storage.cmsSectionPreset.findFirst<Variation>({ where: { id } });
const versions = (access: CmsAccess, presetId: string) =>
  access.storage.cmsSectionPresetVersion.findMany<Version>({ where: { presetId }, orderBy: { version: 'asc' } });
// The engine marks its failures by starting the message with its reference.
function engineFailure(code: string): Error & { ref: string } {
  const failure = cmsError(code, { test: true });
  return Object.assign(new Error(`[${failure.ref}] ${failure.description}`), { ref: failure.ref });
}
// The first count of pages sees none, as if a page were linked a moment later; the write's own count is the truth.
function linkedMidRequest(access: CmsAccess): CmsAccess & { counts: () => number } {
  let counts = 0;
  return {
    ...access,
    counts: () => counts,
    storage: {
      ...access.storage,
      cmsViewSlot: { ...access.storage.cmsViewSlot, findMany: (args: never) => ((counts += 1) === 1 ? Promise.resolve([]) : access.storage.cmsViewSlot.findMany(args)) },
    },
  } as CmsAccess & { counts: () => number };
}
const allSwitches = { isEnabled: async () => true };

describe('readVariationBlastRadius', () => {
  it('says how many of this site\'s pages use the variation, and which', async () => {
    const access = testAccess('site-a');
    const mine = await variation(access);
    await useOnPages(access, mine.id, 2);
    await useOnPages({ ...access, organizationId: 'site-b' }, mine.id, 3);

    const response = await blastRadius(access, first.id, mine.id);
    const body = (await response.json()) as { blastRadius: { pageCount: number; pages: Array<{ route: string }> } };

    expect(response.status).toBe(200);
    expect(body.blastRadius.pageCount).toBe(2);
    expect(body.blastRadius.pages.map(page => page.route).sort()).toEqual(['/site-a-0', '/site-a-1']);
  });

  it('answers 404 with CMS_230 for another site\'s variation, one of another section, an unknown one, or none', async () => {
    const access = testAccess('site-a');
    const theirs = await variation(testAccess('site-b', access.storage));
    const mine = await variation(access);

    const answers = [
      await blastRadius(access, first.id, theirs.id),
      await blastRadius(access, second.id, mine.id),
      await blastRadius(access, first.id, 'no-such-variation'),
      await blastRadius(access, first.id, ''),
    ];

    expect(answers.map(answer => answer.status)).toEqual([404, 404, 404, 404]);
    for (const answer of answers) expect(await answer.json()).toEqual({ error: 'Preset not found', code: 'CMS_230' });
  });

  it('needs only the section-variations switch, then the read limit, and reports a failure under CMS_232', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const mine = await variation(access);
    const asked: string[] = [];
    const limit = vi.fn(async () => null as Response | null);
    const broken = { ...access, storage: { ...access.storage, cmsViewSlot: { ...access.storage.cmsViewSlot, findMany: () => Promise.reject(new Error('disk gone')) } } };

    const on = await blastRadius(access, first.id, mine.id, { isEnabled: async (feature: string) => { asked.push(feature); return feature === 'CMS_SECTION_PRESETS'; }, limit });
    const off = await blastRadius(access, first.id, mine.id, { isEnabled: async () => false, limit });
    limit.mockResolvedValueOnce(new Response(null, { status: 429 }));
    const limited = await blastRadius(access, first.id, mine.id, { ...allSwitches, limit });
    const failed = await blastRadius(broken as CmsAccess, first.id, mine.id, { log });
    const body = (await failed.json()) as { error: string; code: string; ref: string };

    expect([on.status, off.status, limited.status, failed.status]).toEqual([200, 503, 429, 500]);
    expect(asked).toEqual(['CMS_SECTION_PRESETS']);
    expect(limit.mock.calls.map(call => call.slice(1))).toEqual([['cms-variation-blast-radius', 'read'], ['cms-variation-blast-radius', 'read']]);
    expect(body).toMatchObject({ error: 'Failed to load blast radius', code: 'CMS_232' });
    expect(log.errors[0].context).toMatchObject({ ref: body.ref, error: 'disk gone' });
  });
});

describe('updateVariation', () => {
  it('gives a variation no page uses a new look: a new version by the signed-in user, and the changed variation back', async () => {
    const access = testAccess('site-a');
    const mine = await variation(access);

    const response = await update(access, first.id, mine.id, { props: { [lookKey]: 'second' } });
    const body = (await response.json()) as Variation;

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ id: mine.id, name: mine.name, props: { [lookKey]: 'second' } });
    expect(body.currentVersionId).not.toBe(mine.currentVersionId);
    expect((await versions(access, mine.id)).map(version => [version.version, version.props, version.changedBy, version.changeNote])).toEqual([
      [1, { [lookKey]: 'first' }, 'editor-1', 'Variation created'],
      [2, { [lookKey]: 'second' }, 'editor-1', 'Variation look edited'],
    ]);
  });

  it('keeps only the look in the version, and everything it was given on the variation', async () => {
    const access = testAccess('site-a');
    const mine = await variation(access);
    const given = { [lookKey]: 'second', aKeyNoSectionDeclares: 'words of one page' };

    const response = await update(access, first.id, mine.id, { props: given });

    expect(response.status).toBe(200);
    expect(splitLookWords(first.id, given).look).toEqual({ [lookKey]: 'second' });
    expect((await versions(access, mine.id)).at(-1)?.props).toEqual({ [lookKey]: 'second' });
    expect((await current(access, mine.id))?.props).toEqual(given);
  });

  it('refuses a new look for a variation in use until the caller confirms exactly how many pages change', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const mine = await variation(access);
    await useOnPages(access, mine.id, 2);

    const unconfirmed = await update(access, first.id, mine.id, { props: { [lookKey]: 'second' } }, { log });
    const stale = await update(access, first.id, mine.id, { props: { [lookKey]: 'second' }, confirmBlastRadius: 1 });
    const body = (await unconfirmed.json()) as { error: string; code: string; ref: string; blastRadius: { pageCount: number } };
    const untouched = await current(access, mine.id);
    const confirmed = await update(access, first.id, mine.id, { props: { [lookKey]: 'second' }, confirmBlastRadius: 2 });

    expect([unconfirmed.status, stale.status]).toEqual([409, 409]);
    expect(body).toMatchObject({
      error: 'This variation is used on other pages — confirm the blast radius to apply the change to all of them.',
      code: 'CMS_262',
      blastRadius: { pageCount: 2 },
    });
    expect(body.ref).toMatch(/^CMS_262-/);
    expect(log.notes).toEqual([{ level: 'info', message: 'Shared-variation edit refused pending blast-radius confirmation', context: expect.objectContaining({ ref: body.ref, pageCount: 2 }) }]);
    expect(untouched).toMatchObject({ props: { [lookKey]: 'first' }, currentVersionId: mine.currentVersionId });
    expect(confirmed.status).toBe(200);
    expect((await current(access, mine.id))?.props).toEqual({ [lookKey]: 'second' });
  });

  it('is still refused when a page starts using the variation after the check and before the write', async () => {
    const access = testAccess('site-a');
    const mine = await variation(access);
    await useOnPages(access, mine.id, 1);
    const racing = linkedMidRequest(access);

    const response = await update(racing, first.id, mine.id, { props: { [lookKey]: 'second' } });
    const body = (await response.json()) as { error: string; code: string };

    expect(racing.counts()).toBe(1);
    expect(response.status).toBe(409);
    expect(body).toMatchObject({ error: 'This variation\'s page count changed — re-check the blast radius and confirm again.', code: 'CMS_262' });
    expect((await current(access, mine.id))?.props).toEqual({ [lookKey]: 'first' });
  });

  it('changes a name, description or position without a confirmation or a version, even for a variation in use', async () => {
    const access = testAccess('site-a');
    const mine = await variation(access);
    await useOnPages(access, mine.id, 2);
    versionWrite().mockClear();

    const response = await update(access, first.id, mine.id, { name: 'Renamed', description: null, sortOrder: 7 });
    const body = (await response.json()) as Variation;

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ id: mine.id, name: 'Renamed', description: null, sortOrder: 7, props: { [lookKey]: 'first' }, currentVersionId: mine.currentVersionId });
    expect(versionWrite()).not.toHaveBeenCalled();
    expect(await versions(access, mine.id)).toHaveLength(1);
  });

  it('gives the engine only the look, the name fields, the confirmed count and the signed-in user, whatever else the request carries', async () => {
    const access = testAccess('site-a');
    const mine = await variation(access);
    await useOnPages(access, mine.id, 2);
    versionWrite().mockClear();

    const response = await update(access, first.id, mine.id, {
      props: { [lookKey]: 'second' }, name: 'Renamed', confirmBlastRadius: 2,
      changedBy: 'someone-else', organizationId: 'site-b', enforceBlastRadius: false, acknowledgedBlastRadius: 99, id: 'other', sectionType: second.id,
    });

    expect(response.status).toBe(200);
    expect(versionWrite()).toHaveBeenCalledTimes(1);
    expect(versionWrite().mock.calls[0].slice(1, 4)).toStrictEqual(['site-a', mine.id, {
      versionProps: { [lookKey]: 'second' }, presetProps: { [lookKey]: 'second' }, presetMeta: { name: 'Renamed' },
      acknowledgedBlastRadius: 2, enforceBlastRadius: true, changedBy: 'editor-1', changeNote: 'Variation look edited',
    }]);
    expect(await current(access, mine.id)).toMatchObject({ name: 'Renamed', sectionType: first.id, organizationId: 'site-a' });
  });

  it('sends no name fields to the engine when only the look changes', async () => {
    const access = testAccess('site-a');
    const mine = await variation(access);
    versionWrite().mockClear();

    await update(access, first.id, mine.id, { props: { [lookKey]: 'second' } });

    expect(versionWrite().mock.calls[0][3]).toHaveProperty('presetMeta', undefined);
    expect((await current(access, mine.id))?.name).toBe(mine.name);
  });

  it('answers 400 for an edit that changes nothing, and for fields of the wrong kind, and writes nothing', async () => {
    const access = testAccess('site-a');
    const mine = await variation(access);
    versionWrite().mockClear();

    const empty = await update(access, first.id, mine.id, { confirmBlastRadius: 0 });
    const nothing = await update(access, first.id, mine.id, {});
    const emptyBody = (await empty.json()) as { error: string; code: string; ref: string };
    const wrong = [
      await update(access, first.id, mine.id, { name: '' }),
      await update(access, first.id, mine.id, { props: 'not an object' }),
      await update(access, first.id, mine.id, { sortOrder: -1 }),
      await update(access, first.id, mine.id, { props: {}, confirmBlastRadius: '2' }),
    ];

    expect([empty.status, nothing.status]).toEqual([400, 400]);
    expect(emptyBody).toMatchObject({ error: 'No update provided — supply props, name, description, or sortOrder', code: 'CMS_267' });
    expect(emptyBody.ref).toMatch(/^CMS_267-/);
    expect(wrong.map(answer => answer.status)).toEqual([400, 400, 400, 400]);
    expect(await wrong[0].json()).toMatchObject({ error: 'Validation failed', issues: [expect.objectContaining({ path: ['name'] })] });
    expect(versionWrite()).not.toHaveBeenCalled();
    expect(await current(access, mine.id)).toMatchObject({ name: mine.name, sortOrder: mine.sortOrder });
  });

  it('answers 409 with CMS_237 when the new name is another variation\'s, with or without a new look, and changes nothing', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const mine = await variation(access);
    const other = await variation(access);

    const renamed = await update(access, first.id, mine.id, { name: other.name }, { log });
    const withLook = await update(access, first.id, mine.id, { name: other.name, props: { [lookKey]: 'second' } });
    const body = (await renamed.json()) as { error: string; code: string; ref: string };

    expect([renamed.status, withLook.status]).toEqual([409, 409]);
    expect(body).toMatchObject({ error: 'A variation with this name already exists', code: 'CMS_237' });
    expect(log.notes).toEqual([{ level: 'warn', message: 'Section preset name conflict', context: expect.objectContaining({ ref: body.ref }) }]);
    expect(await current(access, mine.id)).toMatchObject({ name: mine.name, props: { [lookKey]: 'first' }, currentVersionId: mine.currentVersionId });
  });

  it('answers 404 with a reference when the variation is deleted while the edit is in flight', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const mine = await variation(access);
    const preset = access.storage.cmsSectionPreset;
    const standIn = (table: Record<string, unknown>): CmsAccess => ({ ...access, storage: { ...access.storage, cmsSectionPreset: { ...preset, ...table } } }) as CmsAccess;
    let reads = 0;
    const goneAfterWrite = standIn({ findFirst: (args: never) => ((reads += 1) === 1 ? preset.findFirst(args) : Promise.resolve(null)) });
    const matchedNothing = standIn({ updateMany: () => Promise.resolve({ count: 0 }) });
    const missingRow = standIn({ updateMany: () => Promise.reject(Object.assign(new Error('Record to update not found'), { code: 'P2025' })) });

    const afterWrite = await update(goneAfterWrite, first.id, mine.id, { name: 'Renamed' }, { log });
    const noRow = await update(matchedNothing, first.id, mine.id, { name: 'Again' }, { log });
    const backstop = await update(missingRow, first.id, mine.id, { name: 'Again' }, { log });
    const bodies = (await Promise.all([afterWrite, noRow, backstop].map(answer => answer.json()))) as Array<{ error: string; code: string; ref: string }>;

    expect([afterWrite.status, noRow.status, backstop.status]).toEqual([404, 404, 404]);
    for (const body of bodies) {
      expect(body).toMatchObject({ error: 'Variation not found', code: 'CMS_230' });
      expect(body.ref).toMatch(/^CMS_230-/);
    }
    expect(log.notes.map(entry => [entry.level, entry.message, entry.context?.ref])).toEqual([
      ['info', 'Variation vanished after write (concurrent delete)', bodies[0].ref],
      ['info', 'Metadata update matched no owned row (concurrent delete / cross-org)', bodies[1].ref],
      ['info', 'Section preset write hit a concurrent delete (P2025 backstop)', bodies[2].ref],
    ]);
    expect(log.errors).toEqual([]);
  });

  it('writes a name change only to this site\'s variation of this section', async () => {
    const access = testAccess('site-a');
    const mine = await variation(access);
    const updateMany = vi.fn(access.storage.cmsSectionPreset.updateMany);
    const watched = { ...access, storage: { ...access.storage, cmsSectionPreset: { ...access.storage.cmsSectionPreset, updateMany } } } as CmsAccess;

    await update(watched, first.id, mine.id, { name: 'Renamed', organizationId: 'site-b' });

    expect(updateMany.mock.calls).toStrictEqual([[{ where: { id: mine.id, sectionType: first.id, organizationId: 'site-a' }, data: { name: 'Renamed' } }]]);
  });

  it.each([
    ['CMS_266', 400, 'Invalid variation look — props must be an object'],
    ['CMS_265', 404, 'Variation not found'],
    ['CMS_262', 409, 'This variation\'s page count changed — re-check the blast radius and confirm again.'],
    ['CMS_264', 500, 'Failed to save variation'],
  ])('answers an engine failure %s with %i, its own wording and the engine\'s reference', async (code, status, error) => {
    const access = testAccess('site-a');
    const mine = await variation(access);
    const thrown = engineFailure(code);
    versionWrite().mockRejectedValueOnce(thrown);

    const response = await update(access, first.id, mine.id, { props: { [lookKey]: 'second' } });

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error, code, ref: thrown.ref });
  });

  it('answers 404 with CMS_230 for another site\'s variation or one of another section, before reading the request', async () => {
    const access = testAccess('site-a');
    const theirs = await variation(testAccess('site-b', access.storage));
    const mine = await variation(access);

    const foreign = await update(access, first.id, theirs.id, '{ not json');
    const wrongSection = await update(access, second.id, mine.id, { name: 'Renamed' });
    const wrongSectionLook = await update(access, second.id, mine.id, { props: { [lookKey]: 'second' } });
    const none = await update(access, first.id, '', { name: 'Renamed' });

    expect([foreign.status, wrongSection.status, wrongSectionLook.status, none.status]).toEqual([404, 404, 404, 404]);
    for (const answer of [foreign, wrongSection, wrongSectionLook]) expect(await answer.json()).toEqual({ error: 'Preset not found', code: 'CMS_230' });
    expect(await current(access, mine.id)).toMatchObject({ props: { [lookKey]: 'first' }, currentVersionId: mine.currentVersionId });
    expect([(await current(access, theirs.id))?.name, (await current(access, mine.id))?.name]).toEqual([theirs.name, mine.name]);
  });

  it('needs only the section-variations switch, then the update limit, and reports any other failure under CMS_232', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const mine = await variation(access);
    const asked: string[] = [];
    const limit = vi.fn(async () => null as Response | null);

    const on = await update(access, first.id, mine.id, { sortOrder: 3 }, { isEnabled: async (feature: string) => { asked.push(feature); return feature === 'CMS_SECTION_PRESETS'; } });
    const off = await update(access, first.id, mine.id, { name: 'Off' }, { isEnabled: async () => false, limit });
    limit.mockResolvedValueOnce(new Response(null, { status: 429 }));
    const limited = await update(access, first.id, mine.id, { name: 'Limited' }, { ...allSwitches, limit });
    const unreadable = await update(access, first.id, mine.id, '{ not json', { log });
    versionWrite().mockRejectedValueOnce(new Error('disk gone'));
    const failed = await update(access, first.id, mine.id, { props: { [lookKey]: 'second' } }, { log });
    const body = (await failed.json()) as { error: string; code: string; ref: string };

    expect([on.status, off.status, limited.status, unreadable.status, failed.status]).toEqual([200, 503, 429, 400, 500]);
    expect(asked).toEqual(['CMS_SECTION_PRESETS']);
    expect(limit.mock.calls.map(call => call.slice(1))).toEqual([['cms-variation-edit', 'update']]);
    expect(await unreadable.json()).toMatchObject({ code: 'INVALID_JSON' });
    expect(body).toMatchObject({ error: 'Failed to update variation', code: 'CMS_232' });
    expect(log.errors.at(-1)?.context).toMatchObject({ ref: body.ref, error: 'disk gone' });
    expect(await current(access, mine.id)).toMatchObject({ name: mine.name, props: { [lookKey]: 'first' } });
  });
});

describe('what the host is told changed', () => {
  it('a new look for a variation pages use: the whole site, once, after the look is saved and before the answer', async () => {
    const access = testAccess('site-a');
    const mine = await variation(access);
    await useOnPages(access, mine.id, 2);
    const changes: Array<{ change: CmsContentChange; lookAlready: unknown; site: string }> = [];
    const contentChanged = vi.fn(async (who: CmsAccess, change: CmsContentChange) => {
      changes.push({ change, lookAlready: (await current(access, mine.id))?.props[lookKey], site: who.organizationId });
    });

    const response = await update(access, first.id, mine.id, { props: { [lookKey]: 'second' }, name: 'Renamed', confirmBlastRadius: 2 }, { contentChanged });

    expect(response.status).toBe(200);
    expect(changes).toEqual([{ change: { scope: 'site' }, lookAlready: 'second', site: 'site-a' }]);
  });

  it('nothing, when no page of this site shows the variation or its look did not change', async () => {
    const access = testAccess('site-a');
    const unused = await variation(access);
    const used = await variation(access);
    await useOnPages(access, used.id, 2);
    await useOnPages({ ...access, organizationId: 'site-b' }, unused.id, 1);
    const contentChanged = vi.fn();
    const limit = vi.fn(async () => new Response(null, { status: 429 }));

    const answers = [
      await update(access, first.id, unused.id, { props: { [lookKey]: 'second' } }, { contentChanged }),
      await update(access, first.id, used.id, { name: 'Renamed', sortOrder: 4 }, { contentChanged }),
      await update(access, first.id, used.id, { props: { [lookKey]: 'second' } }, { contentChanged }),
      await update(access, first.id, used.id, { props: { [lookKey]: 'second' }, confirmBlastRadius: 2 }, { contentChanged, limit }),
      await update(access, first.id, used.id, { props: 7, confirmBlastRadius: 2 }, { contentChanged }),
      await blastRadius(access, first.id, used.id, { contentChanged }),
    ];

    expect(answers.map(answer => answer.status)).toEqual([200, 200, 409, 429, 400, 200]);
    expect(contentChanged).not.toHaveBeenCalled();
  });

  it('nothing, when the look could not be saved', async () => {
    const access = testAccess('site-a');
    const mine = await variation(access);
    await useOnPages(access, mine.id, 1);
    const contentChanged = vi.fn();
    versionWrite().mockRejectedValueOnce(engineFailure('CMS_264'));
    const engineFailed = await update(access, first.id, mine.id, { props: { [lookKey]: 'second' }, confirmBlastRadius: 1 }, { contentChanged });
    versionWrite().mockRejectedValueOnce(new Error('disk gone'));
    const failed = await update(access, first.id, mine.id, { props: { [lookKey]: 'second' }, confirmBlastRadius: 1 }, { contentChanged, log: testLogger() });

    expect([engineFailed.status, failed.status]).toEqual([500, 500]);
    expect(contentChanged).not.toHaveBeenCalled();
  });

  it('nothing for a delete, since each page keeps the look it had', async () => {
    const access = testAccess('site-a');
    const mine = await variation(access);
    await useOnPages(access, mine.id, 2);
    const contentChanged = vi.fn();

    const response = await remove(access, first.id, mine.id, '?confirmBlastRadius=2', { contentChanged });

    expect(response.status).toBe(200);
    expect(contentChanged).not.toHaveBeenCalled();
  });

  it('a saved look whose refresh the host could not do is answered as failed, with the look kept', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const mine = await variation(access);
    await useOnPages(access, mine.id, 1);

    const response = await update(access, first.id, mine.id, { props: { [lookKey]: 'second' }, confirmBlastRadius: 1 }, {
      log, contentChanged: async () => { throw new Error('cache down'); },
    });
    const body = (await response.json()) as { error: string; code: string; ref: string };

    expect(response.status).toBe(500);
    expect(body).toMatchObject({ error: 'Failed to update variation', code: 'CMS_232' });
    expect(log.errors[0].context).toMatchObject({ ref: body.ref, error: 'cache down' });
    expect((await current(access, mine.id))?.props).toEqual({ [lookKey]: 'second' });
  });
});

describe('removeVariation', () => {
  it('deletes a variation no page uses', async () => {
    const access = testAccess('site-a');
    const mine = await variation(access);

    const response = await remove(access, first.id, mine.id);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: true, inlinedSlotCount: 0 });
    expect(await current(access, mine.id)).toBeNull();
    expect(deletion().mock.calls[0].slice(1, 4)).toStrictEqual(['site-a', mine.id, undefined]);
    expect(deletion().mock.calls[0][5]).toBe(true);
  });

  it('refuses to delete a variation in use until the caller confirms how many pages, then copies its look into each page first', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const mine = await variation(access);
    const slots = await useOnPages(access, mine.id, 2);

    const unconfirmed = await remove(access, first.id, mine.id, '', { log });
    const stale = await remove(access, first.id, mine.id, '?confirmBlastRadius=1');
    const body = (await unconfirmed.json()) as { error: string; code: string; ref: string; blastRadius: { pageCount: number } };
    const stillThere = await current(access, mine.id);
    const confirmed = await remove(access, first.id, mine.id, '?confirmBlastRadius=2');
    const after = await access.storage.cmsViewSlot.findMany<{ id: string; presetId: string | null; props: Record<string, unknown> }>({ where: { id: { in: slots } } });

    expect([unconfirmed.status, stale.status]).toEqual([409, 409]);
    expect(body).toMatchObject({
      error: 'This variation is used on other pages — confirm the blast radius to delete it (its look is baked into each page first).',
      code: 'CMS_263',
      blastRadius: { pageCount: 2 },
    });
    expect(body.ref).toMatch(/^CMS_263-/);
    expect(log.notes).toEqual([{ level: 'info', message: 'In-use-variation delete refused pending blast-radius confirmation', context: expect.objectContaining({ ref: body.ref, pageCount: 2 }) }]);
    expect(stillThere?.id).toBe(mine.id);
    expect(confirmed.status).toBe(200);
    expect(await confirmed.json()).toEqual({ deleted: true, inlinedSlotCount: 2 });
    expect(after.map(slot => [slot.presetId, slot.props])).toEqual([[null, { [lookKey]: 'first' }], [null, { [lookKey]: 'first' }]]);
    expect(await current(access, mine.id)).toBeNull();
  });

  it.each([
    ['', undefined], ['?confirmBlastRadius=', undefined], ['?confirmBlastRadius=%20', undefined], ['?confirmBlastRadius=abc', undefined],
    ['?confirmBlastRadius=2.5', undefined], ['?confirmBlastRadius=-5', undefined], ['?confirmBlastRadius=0', 0], ['?confirmBlastRadius=%203%20', 3],
  ])('reads the confirmation "%s" as %s', async (query, confirmed) => {
    const access = testAccess('site-a');
    const unused = await variation(access);
    const used = await variation(access);
    await useOnPages(access, used.id, 3);

    const unusedAnswer = await remove(access, first.id, unused.id, query);
    const usedAnswer = await remove(access, first.id, used.id, query);

    expect(unusedAnswer.status).toBe(200);
    expect(deletion().mock.calls[0][3]).toBe(confirmed);
    expect(usedAnswer.status).toBe(confirmed === 3 ? 200 : 409);
    expect((await current(access, used.id)) === null).toBe(confirmed === 3);
  });

  it('is still refused when a page starts using the variation after the check and before the delete', async () => {
    const access = testAccess('site-a');
    const mine = await variation(access);
    await useOnPages(access, mine.id, 1);
    const racing = linkedMidRequest(access);

    const response = await remove(racing, first.id, mine.id);
    const body = (await response.json()) as { error: string; code: string };

    expect(racing.counts()).toBe(1);
    expect(response.status).toBe(409);
    expect(body).toMatchObject({ error: 'This variation\'s page count changed — re-check the blast radius and confirm again.', code: 'CMS_263' });
    expect((await current(access, mine.id))?.id).toBe(mine.id);
  });

  it('answers 404 with CMS_230 for another site\'s variation or one of another section, and deletes nothing', async () => {
    const access = testAccess('site-a');
    const theirs = await variation(testAccess('site-b', access.storage));
    const mine = await variation(access);

    const foreign = await remove(access, first.id, theirs.id);
    const wrongSection = await remove(access, second.id, mine.id);
    const none = await remove(access, first.id, '');

    expect([foreign.status, wrongSection.status, none.status]).toEqual([404, 404, 404]);
    expect(await foreign.json()).toEqual({ error: 'Preset not found', code: 'CMS_230' });
    expect(deletion()).not.toHaveBeenCalled();
    expect([(await current(access, theirs.id))?.id, (await current(access, mine.id))?.id]).toEqual([theirs.id, mine.id]);
  });

  it('needs only the section-variations switch, then the delete limit; engine failures keep their answer and any other is CMS_233', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const mine = await variation(access);
    const asked: string[] = [];
    const limit = vi.fn(async () => null as Response | null);

    const spare = await variation(access);
    const on = await remove(access, first.id, spare.id, '', { isEnabled: async (feature: string) => { asked.push(feature); return feature === 'CMS_SECTION_PRESETS'; } });
    const off = await remove(access, first.id, mine.id, '', { isEnabled: async () => false, limit });
    limit.mockResolvedValueOnce(new Response(null, { status: 429 }));
    const limited = await remove(access, first.id, mine.id, '', { ...allSwitches, limit });
    const raced = engineFailure('CMS_263');
    deletion().mockRejectedValueOnce(raced);
    const engine = await remove(access, first.id, mine.id);
    deletion().mockRejectedValueOnce(new Error('disk gone'));
    const failed = await remove(access, first.id, mine.id, '', { log });
    const body = (await failed.json()) as { error: string; code: string; ref: string };

    expect([on.status, off.status, limited.status, engine.status, failed.status]).toEqual([200, 503, 429, 409, 500]);
    expect(asked).toEqual(['CMS_SECTION_PRESETS']);
    expect(limit.mock.calls.map(call => call.slice(1))).toEqual([['cms-variation-delete', 'delete']]);
    expect(await engine.json()).toEqual({ error: 'This variation\'s page count changed — re-check the blast radius and confirm again.', code: 'CMS_263', ref: raced.ref });
    expect(body).toMatchObject({ error: 'Failed to delete variation', code: 'CMS_233' });
    expect(log.errors[0].context).toMatchObject({ ref: body.ref, error: 'disk gone' });
    expect((await current(access, mine.id))?.id).toBe(mine.id);
  });
});
