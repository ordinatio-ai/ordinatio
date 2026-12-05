import { afterEach, describe, expect, it, vi } from 'vitest';
import '../index';
import { SECTION_LOOK_WORDS } from '../templates/look-words';
import { listSections } from '../templates/sections/types';
import { NAMING_MAX_ATTEMPTS, VARIATION_ADJECTIVES, VARIATION_ANIMALS, generateVariationName } from '../variations/variation-naming';
import { createVariation, listVariations } from './variations';
import { testAccess, testHost, testLogger } from './test-host';
import type { CmsAccess } from './host';

interface Variation { id: string; name: string; description: string | null; sectionType: string; organizationId: string; props: Record<string, unknown>; sortOrder: number; currentVersionId: string | null }
interface Version { id: string; presetId: string; version: number; props: Record<string, unknown>; changedBy: string; changeNote: string }

const [first, second] = listSections();
const url = (type: string) => `https://example.test/api/cms/sections/${type}`;
const list = (access: CmsAccess, type: string, extra = {}) => listVariations(testHost(access, extra))(new Request(url(type)), { type });
const create = (access: CmsAccess, type: string, body: unknown, extra = {}) =>
  createVariation(testHost(access, extra))(
    new Request(url(type), { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }),
    { type },
  );
const variations = (access: CmsAccess) => access.storage.cmsSectionPreset.findMany<Variation>({ orderBy: { createdAt: 'asc' } });
const versions = (access: CmsAccess) => access.storage.cmsSectionPresetVersion.findMany<Version>({ orderBy: { createdAt: 'asc' } });
const nameClash = (meta?: unknown) => Object.assign(new Error('unique'), { code: 'P2002', ...(meta === undefined ? {} : { meta }) });

// A storage whose variation writes fail as told, for the first `times` attempts.
function failingCreates(access: CmsAccess, thrown: unknown, times = Number.POSITIVE_INFINITY) {
  let attempts = 0;
  const storage = {
    ...access.storage,
    $transaction: (run: (tx: unknown) => Promise<unknown>) => {
      attempts += 1;
      return attempts <= times ? Promise.reject(thrown) : access.storage.$transaction(run as never);
    },
  };
  return { access: { ...access, storage } as CmsAccess, attempts: () => attempts };
}

describe('listVariations', () => {
  it('lists this site\'s variations of one section, in their set order then oldest first, with the base look ahead of them', async () => {
    const access = testAccess('site-a');
    const save = (sectionType: string, organizationId: string, name: string, sortOrder: number, day: number) =>
      access.storage.cmsSectionPreset.create({ data: { sectionType, organizationId, name, props: {}, sortOrder, createdAt: new Date(Date.UTC(2026, 0, day)) } });
    await save(first.id, 'site-a', 'Later same order', 0, 3);
    await save(first.id, 'site-a', 'Earlier same order', 0, 2);
    await save(first.id, 'site-a', 'Placed first', -1, 9);
    await save(second.id, 'site-a', 'Other section', 0, 1);
    await save(first.id, 'site-b', 'Theirs', 0, 1);

    const response = await list(access, first.id);
    const body = (await response.json()) as { base: unknown; variations: Variation[] };

    expect(response.status).toBe(200);
    expect(body.base).toEqual({ sectionType: first.id, name: 'Base', props: {} });
    expect(body.variations.map(variation => variation.name)).toEqual(['Placed first', 'Earlier same order', 'Later same order']);
    expect(Object.keys(body)).toEqual(['base', 'variations']);
  });

  it('answers 404 with CMS_234 for a section that is not registered, or no section at all, without reading', async () => {
    const access = testAccess('site-a');
    const findMany = vi.fn(access.storage.cmsSectionPreset.findMany);
    const watched = { ...access, storage: { ...access.storage, cmsSectionPreset: { ...access.storage.cmsSectionPreset, findMany } } };

    const unknown = await list(watched, 'not-a-section');
    const missing = await listVariations(testHost(watched))(new Request(url('x')));

    expect([unknown.status, missing.status]).toEqual([404, 404]);
    expect(await unknown.json()).toEqual({ error: 'Unknown section type', code: 'CMS_234' });
    expect(findMany).not.toHaveBeenCalled();
  });

  it('is not rate limited, is switched off with section variations, and reports a storage failure under its own code', async () => {
    const access = testAccess('site-a');
    const limit = vi.fn(async () => null);
    const log = testLogger();
    const broken = { ...access, storage: { ...access.storage, cmsSectionPreset: { ...access.storage.cmsSectionPreset, findMany: () => Promise.reject(new Error('disk gone')) } } };

    const ok = await list(access, first.id, { limit });
    const off = await list(access, first.id, { isEnabled: (feature: string) => feature !== 'CMS_SECTION_PRESETS' });
    const failed = await list(broken, first.id, { log });
    const body = (await failed.json()) as { error: string; code: string; ref: string };

    expect(ok.status).toBe(200);
    expect(limit).not.toHaveBeenCalled();
    expect(off.status).toBe(503);
    expect(failed.status).toBe(500);
    expect(body).toMatchObject({ error: 'Failed to list variations', code: 'CMS_VARIATION_LIST' });
    expect(log.errors[0].context).toMatchObject({ route: `GET /api/cms/sections/${first.id}`, ref: body.ref, error: 'disk gone' });
  });
});

describe('createVariation', () => {
  it('saves the variation under a name the system chose, with a first version holding only its look', async () => {
    const access = testAccess('site-a');
    const lookKey = SECTION_LOOK_WORDS[first.id].look[0];
    // Part of the look in some other section, but not in this one.
    const othersLookKeys = [...new Set(Object.values(SECTION_LOOK_WORDS).flatMap(entry => [...entry.look]))]
      .filter(key => !SECTION_LOOK_WORDS[first.id].look.includes(key));
    const props: Record<string, unknown> = { heading: 'Welcome', anything: 1, [lookKey]: 'a look value' };
    for (const key of othersLookKeys) props[key] = 'belongs to another section\'s look';

    const response = await create(access, first.id, { description: 'Dark hero', props });
    const body = (await response.json()) as Variation;
    const [saved] = await variations(access);
    const [version] = await versions(access);
    const [adjective, animal] = saved.name.split(' ');

    expect(response.status).toBe(201);
    expect(saved).toMatchObject({ id: body.id, sectionType: first.id, organizationId: 'site-a', description: 'Dark hero', props, sortOrder: 0, currentVersionId: version.id });
    expect(body.currentVersionId).toBe(version.id);
    expect(VARIATION_ADJECTIVES).toContain(adjective);
    expect(VARIATION_ANIMALS).toContain(animal);
    expect(version).toMatchObject({ presetId: saved.id, version: 1, changedBy: 'editor-1', changeNote: 'Variation created' });
    expect(othersLookKeys.length).toBeGreaterThan(0);
    expect(version.props).toEqual({ [lookKey]: 'a look value' });
  });

  it('ignores a name, a site or an owner sent in the request', async () => {
    const access = testAccess('site-a');

    const response = await create(access, first.id, { props: {}, name: 'My Own Name', organizationId: 'site-b', sectionType: second.id, sortOrder: 9, id: 'chosen-id', changedBy: 'someone-else' });
    const [saved] = await variations(access);
    const [version] = await versions(access);

    expect(response.status).toBe(201);
    expect(saved.name).not.toBe('My Own Name');
    expect(saved).toMatchObject({ organizationId: 'site-a', sectionType: first.id, sortOrder: 0 });
    expect(saved.id).not.toBe('chosen-id');
    expect(version.changedBy).toBe('editor-1');
  });

  describe('against the storage\'s own rule that a name is used once per section and site', () => {
    // The name generator draws from Math.random. Pinned to one value it draws
    // the same name every time; let go after a number of calls it draws others.
    afterEach(() => {
      vi.restoreAllMocks();
    });

    function pinRandom(freeAfterCalls = Number.POSITIVE_INFINITY) {
      let calls = 0;
      const spy = vi.spyOn(Math, 'random').mockImplementation(() => {
        calls += 1;
        return calls <= freeAfterCalls ? 0 : 0.5;
      });
      return { calls: () => calls, restore: () => spy.mockRestore() };
    }

    it('draws a different name when the first is taken, and saves under it', async () => {
      const access = testAccess('site-a');
      const pinned = pinRandom();
      const taken = (await (await create(access, first.id, { props: {} })).json()) as Variation;
      const callsPerDraw = pinned.calls();
      pinned.restore();
      const oneClash = pinRandom(callsPerDraw);

      const response = await create(access, first.id, { props: {} });
      const fresh = (await response.json()) as Variation;
      oneClash.restore();

      expect(response.status).toBe(201);
      expect(fresh.name).not.toBe(taken.name);
      expect(oneClash.calls()).toBe(callsPerDraw * 2);
      expect((await variations(access)).map(row => row.name).sort()).toEqual([taken.name, fresh.name].sort());
      expect(await versions(access)).toHaveLength(2);
    });

    it('gives up with 409 when every draw is taken, adds nothing, and leaves the name free for another section and site', async () => {
      const access = testAccess('site-a');
      const pinned = pinRandom();
      const taken = (await (await create(access, first.id, { props: {} })).json()) as Variation;
      const callsPerDraw = pinned.calls();

      const again = await create(access, first.id, { props: {} });
      const drawsOnRetry = (pinned.calls() - callsPerDraw) / callsPerDraw;
      const otherSection = await create(access, second.id, { props: {} });
      const otherSite = await create({ ...access, organizationId: 'site-b' }, first.id, { props: {} });
      pinned.restore();

      expect(again.status).toBe(409);
      expect((await again.json()).code).toBe('CMS_268');
      expect(drawsOnRetry).toBe(NAMING_MAX_ATTEMPTS);
      expect([otherSection.status, otherSite.status]).toEqual([201, 201]);
      expect((await variations(access)).map(row => `${row.name} | ${row.sectionType} | ${row.organizationId}`).sort()).toEqual(
        [`${taken.name} | ${first.id} | site-a`, `${taken.name} | ${second.id} | site-a`, `${taken.name} | ${first.id} | site-b`].sort(),
      );
    });
  });

  it('counts each failed save as one attempt before it succeeds', async () => {
    const real = testAccess('site-a');
    const twiceTaken = failingCreates(real, nameClash({ target: ['sectionType', 'organizationId', 'name'] }), 2);

    const response = await create(twiceTaken.access, first.id, { props: {} });

    expect(response.status).toBe(201);
    expect(twiceTaken.attempts()).toBe(3);
    expect(await variations(real)).toHaveLength(1);
    expect(await versions(real)).toHaveLength(1);
  });

  it.each([
    ['the driver\'s list of columns', { driverAdapterError: { cause: { constraint: { fields: ['"sectionType"', '"organizationId"', 'name'] } } } }],
    ['the name of the constraint', { target: 'CmsSectionPreset_sectionType_organizationId_name_key' }],
    ['no columns at all', undefined],
  ])('recognises a taken name reported as %s', async (_label, meta) => {
    const real = testAccess('site-a');
    const onceTaken = failingCreates(real, nameClash(meta), 1);

    const response = await create(onceTaken.access, first.id, { props: {} });

    expect(response.status).toBe(201);
    expect(onceTaken.attempts()).toBe(2);
    expect(await variations(real)).toHaveLength(1);
  });

  it('gives up after the allowed number of draws with 409 CMS_268', async () => {
    const real = testAccess('site-a');
    const log = testLogger();
    const alwaysTaken = failingCreates(real, nameClash({ target: ['name'] }));

    const response = await create(alwaysTaken.access, first.id, { props: {} }, { log });
    const body = (await response.json()) as { error: string; code: string; ref: string };

    expect(response.status).toBe(409);
    expect(body.code).toBe('CMS_268');
    expect(alwaysTaken.attempts()).toBe(NAMING_MAX_ATTEMPTS);
    expect(log.notes).toEqual([{ level: 'warn', message: 'Auto-naming exhausted for section variation', context: { route: `POST /api/cms/sections/${first.id}`, ref: body.ref } }]);
    expect(body.error).toBe('Could not find a free name for this variation — the name space for this section is effectively full. Remove some unused variations and try again.');
  });

  it.each([
    ['a uniqueness clash on other columns', nameClash({ target: ['presetId', 'version'] })],
    ['any other storage failure', new Error('disk gone')],
  ])('stops at once on %s and reports a failure under CMS_231', async (_label, thrown) => {
    const real = testAccess('site-a');
    const log = testLogger();
    const failing = failingCreates(real, thrown);

    const response = await create(failing.access, first.id, { props: {} }, { log });
    const body = (await response.json()) as { error: string; code: string; ref: string };

    expect(response.status).toBe(500);
    expect(body).toMatchObject({ error: 'Failed to create variation', code: 'CMS_231' });
    expect(failing.attempts()).toBe(1);
    expect(log.errors).toHaveLength(1);
  });

  it('leaves nothing behind when the first version cannot be saved', async () => {
    const access = testAccess('site-a');
    const noVersions = { ...access, storage: { ...access.storage, $transaction: (run: (tx: never) => Promise<unknown>) => access.storage.$transaction((tx => run({ ...tx, cmsSectionPresetVersion: { ...tx.cmsSectionPresetVersion, create: () => Promise.reject(new Error('disk gone')) } } as never)) as never) } };

    const response = await create(noVersions as CmsAccess, first.id, { props: {} });

    expect(response.status).toBe(500);
    expect(await variations(access)).toEqual([]);
    expect(await versions(access)).toEqual([]);
  });

  it('answers 400 with CMS_234 for a section that is not registered, and 400 with the issues for a bad body', async () => {
    const access = testAccess('site-a');

    const unknown = await create(access, 'not-a-section', { props: {} });
    const unknownBeforeBody = await create(access, 'not-a-section', 'this is not json');
    const noProps = await create(access, first.id, { description: 'x' });
    const longDescription = await create(access, first.id, { props: {}, description: 'd'.repeat(1001) });
    const answer = (await noProps.json()) as { error: string; issues: Array<{ path: string[] }> };

    expect([unknown.status, noProps.status, longDescription.status]).toEqual([400, 400, 400]);
    expect(await unknown.json()).toEqual({ error: 'Unknown section type', code: 'CMS_234' });
    expect(unknownBeforeBody.status).toBe(400);
    expect((await unknownBeforeBody.json()).code).toBe('CMS_234');
    expect(answer.error).toBe('Validation failed');
    expect(answer.issues[0].path).toEqual(['props']);
    expect(await variations(access)).toEqual([]);
  });

  it('asks the host\'s limit before looking at the section or the body; is switched off with section variations', async () => {
    const access = testAccess('site-a');
    const limit = vi.fn(async () => new Response(null, { status: 429 }));

    const limited = await create(access, 'not-a-section', 'this is not json', { limit });
    const off = await create(access, first.id, { props: {} }, { isEnabled: (feature: string) => feature !== 'CMS_SECTION_PRESETS' });

    expect(limited.status).toBe(429);
    expect(limit).toHaveBeenCalledWith(access, 'cms-preset-create', 'create');
    expect(off.status).toBe(503);
    expect(await variations(access)).toEqual([]);
  });
});
