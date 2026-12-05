import { describe, expect, it, vi } from 'vitest';
import { GLOBAL_SECTION_KEYS } from '../ssg/global-sections';
import { getGlobalSection, updateGlobalSection } from './global-sections';
import { testAccess, testHost, testLogger } from './test-host';
import type { CmsAccess, CmsContentChange } from './host';

interface Section { id: string; key: string; component: string; props: Record<string, unknown>; organizationId: string }

const url = (key: string) => `https://example.test/api/cms/global-sections/${key}`;
const read = (access: CmsAccess, key: string, extra = {}) => getGlobalSection(testHost(access, extra))(new Request(url(key)), { key });
const patch = (access: CmsAccess, key: string, body: unknown, extra = {}) =>
  updateGlobalSection(testHost(access, extra))(
    new Request(url(key), { method: 'PATCH', body: typeof body === 'string' ? body : JSON.stringify(body) }),
    { key },
  );
const stored = (access: CmsAccess) => access.storage.cmsGlobalSection.findMany<Section>({ orderBy: { organizationId: 'asc' } });

describe('updateGlobalSection', () => {
  it('creates the section on its first save and replaces what it shows on the next, one row per site', async () => {
    const access = testAccess('site-a');

    const first = await patch(access, 'navigation', { props: { links: [{ label: 'Home', url: '/' }] } });
    const created = (await first.json()) as Section;
    const second = await patch(access, 'navigation', { props: { links: [] } });
    const updated = (await second.json()) as Section;

    expect([first.status, second.status]).toEqual([200, 200]);
    expect(created).toMatchObject({ key: 'navigation', component: 'navigation', organizationId: 'site-a', props: { links: [{ label: 'Home', url: '/' }] } });
    expect(updated).toMatchObject({ id: created.id, props: { links: [] } });
    expect(await stored(access)).toHaveLength(1);
  });

  it('keeps each site\'s section, and each key, apart', async () => {
    const access = testAccess('site-a');
    const other = { ...access, organizationId: 'site-b' };

    await patch(access, 'navigation', { props: { owner: 'a' } });
    await patch(other, 'navigation', { props: { owner: 'b' } });
    await patch(access, 'footer', { props: { owner: 'a-footer' } });

    expect((await stored(access)).map(row => [row.organizationId, row.key, row.props.owner]).sort()).toEqual([
      ['site-a', 'footer', 'a-footer'], ['site-a', 'navigation', 'a'], ['site-b', 'navigation', 'b'],
    ]);
    expect(((await (await read(access, 'navigation')).json()) as Section).props).toEqual({ owner: 'a' });
    expect(((await (await read(other, 'navigation')).json()) as Section).props).toEqual({ owner: 'b' });
  });

  it('tells the host the whole site changed, once, after the save and before it answers', async () => {
    const access = testAccess('site-a');
    const changes: Array<{ change: CmsContentChange; savedAlready: number; site: string }> = [];
    const contentChanged = vi.fn(async (who: CmsAccess, change: CmsContentChange) => {
      changes.push({ change, savedAlready: (await stored(access)).length, site: who.organizationId });
    });

    const response = await patch(access, 'footer', { props: {} }, { contentChanged });

    expect(response.status).toBe(200);
    expect(changes).toEqual([{ change: { scope: 'site' }, savedAlready: 1, site: 'site-a' }]);
    expect(contentChanged).toHaveBeenCalledWith(access, { scope: 'site' });
  });

  it('does not tell the host anything changed when nothing was saved', async () => {
    const access = testAccess('site-a');
    const contentChanged = vi.fn();
    const limit = vi.fn(async () => new Response(null, { status: 429 }));

    const badKey = await patch(access, 'sidebar', { props: {} }, { contentChanged });
    const badBody = await patch(access, 'footer', { props: 'not an object' }, { contentChanged });
    const limited = await patch(access, 'footer', { props: {} }, { contentChanged, limit });
    const missing = await read(access, 'footer', { contentChanged });

    expect([badKey.status, badBody.status, limited.status, missing.status]).toEqual([400, 400, 429, 404]);
    expect(contentChanged).not.toHaveBeenCalled();
    expect(await stored(access)).toEqual([]);
  });

  it('does not tell the host anything changed when a saved section is read', async () => {
    const access = testAccess('site-a');
    await patch(access, 'footer', { props: { saved: true } });
    const contentChanged = vi.fn();

    const response = await read(access, 'footer', { contentChanged });

    expect(response.status).toBe(200);
    expect(((await response.json()) as Section).props).toEqual({ saved: true });
    expect(contentChanged).not.toHaveBeenCalled();
  });

  it('answers as failed, under its own code, when the host could not refresh the site, although the save stands', async () => {
    const access = testAccess('site-a');
    const log = testLogger();

    const response = await patch(access, 'footer', { props: { saved: true } }, { log, contentChanged: () => Promise.reject(new Error('cache down')) });
    const body = (await response.json()) as { error: string; code: string; ref: string };

    expect(response.status).toBe(500);
    expect(body).toMatchObject({ error: 'Failed to update sitewide section', code: 'CMS_GLOBAL_SECTION_UPDATE' });
    expect(log.errors[0].context).toMatchObject({ route: 'PATCH /api/cms/global-sections/footer', ref: body.ref, error: 'cache down' });
    expect((await stored(access))[0].props).toEqual({ saved: true });
  });

  it.each([['sidebar'], ['Navigation'], ['']])('refuses the key "%s" with the accepted ones named, before reading the body', async key => {
    const access = testAccess('site-a');
    const request = new Request(url(key || 'x'), { method: 'PATCH', body: JSON.stringify({ props: {} }) });

    const response = await updateGlobalSection(testHost(access))(request, { key });
    const body = (await response.json()) as { error: string; code: string; ref: string };

    expect(response.status).toBe(400);
    expect(body).toMatchObject({ error: `"${key}" is not a valid sitewide section key. Accepted: navigation, footer.`, code: 'CMS_GLOBAL_SECTION_INVALID_KEY' });
    expect(request.bodyUsed).toBe(false);
  });

  it('refuses a missing key, a body with no props, and props that are not an object', async () => {
    const access = testAccess('site-a');

    const noKey = await updateGlobalSection(testHost(access))(new Request(url('x'), { method: 'PATCH', body: JSON.stringify({ props: {} }) }));
    const noProps = await patch(access, 'footer', {});
    const listProps = await patch(access, 'footer', { props: ['a'] });
    const answer = (await noProps.json()) as { error: string; details: Array<{ path: string[] }> };

    expect([noKey.status, noProps.status, listProps.status]).toEqual([400, 400, 400]);
    expect((await noKey.json()).code).toBe('CMS_GLOBAL_SECTION_INVALID_KEY');
    expect(answer).toMatchObject({ error: 'Validation failed' });
    expect(answer.details[0].path).toEqual(['props']);
    expect(await stored(access)).toEqual([]);
  });

  it('stores only what the section shows, taking the site and the section from the session and the address', async () => {
    const access = testAccess('site-a');

    const forged = { organizationId: 'site-b', key: 'navigation', component: 'hero', id: 'chosen-id' };
    const response = await patch(access, 'footer', { props: { note: 'kept' }, ...forged });
    const [saved] = await stored(access);
    const again = await patch(access, 'footer', { props: { note: 'changed' }, ...forged });
    const resaved = await stored(access);

    expect([response.status, again.status]).toEqual([200, 200]);
    expect(saved).toMatchObject({ key: 'footer', component: 'footer', organizationId: 'site-a', props: { note: 'kept' } });
    expect(saved.id).not.toBe('chosen-id');
    expect(resaved).toHaveLength(1);
    expect(resaved[0]).toMatchObject({ id: saved.id, key: 'footer', component: 'footer', organizationId: 'site-a', props: { note: 'changed' } });
  });

  it('asks the host\'s limit before looking at the key or the body; is switched off with the CMS; reports a storage failure under its code', async () => {
    const access = testAccess('site-a');
    const limit = vi.fn(async () => new Response(null, { status: 429 }));
    const log = testLogger();
    const broken = { ...access, storage: { ...access.storage, cmsGlobalSection: { ...access.storage.cmsGlobalSection, upsert: () => Promise.reject(new Error('disk gone')) } } };

    const limited = await patch(access, 'sidebar', 'this is not json', { limit });
    const off = await patch(access, 'footer', { props: {} }, { isEnabled: () => false });
    const unreadable = await patch(access, 'footer', 'this is not json', { log });
    const failed = await patch(broken, 'footer', { props: {} }, { log });

    expect(limited.status).toBe(429);
    expect(limit).toHaveBeenCalledWith(access, 'cms-global-section-update', 'update');
    expect(off.status).toBe(503);
    expect([unreadable.status, failed.status]).toEqual([400, 500]);
    expect(await unreadable.json()).toMatchObject({ code: 'INVALID_JSON' });
    expect(await failed.json()).toMatchObject({ error: 'Failed to update sitewide section', code: 'CMS_GLOBAL_SECTION_UPDATE' });
    expect(log.errors.map(entry => entry.context?.error)).toEqual(['disk gone']);
  });
});

describe('the accepted keys', () => {
  it('are navigation and footer, in the order the refusal lists them', () => {
    expect([...GLOBAL_SECTION_KEYS]).toEqual(['navigation', 'footer']);
    expect(GLOBAL_SECTION_KEYS).toHaveLength(2);
    expect(new Set(GLOBAL_SECTION_KEYS).size).toBe(2);
  });
});

describe('getGlobalSection', () => {
  it('answers 404 with its own code until the section has been saved once', async () => {
    const access = testAccess('site-a');
    await patch({ ...access, organizationId: 'site-b' }, 'footer', { props: {} });

    const response = await read(access, 'footer');
    const body = (await response.json()) as { error: string; code: string; ref: string };

    expect(response.status).toBe(404);
    expect(body).toMatchObject({ error: 'No sitewide section exists for this key yet', code: 'CMS_GLOBAL_SECTION_NOT_FOUND' });
    expect(body.ref).toMatch(/^CMS_GLOBAL_SECTION_NOT_FOUND-/);
  });

  it('refuses an unknown key without reading, is not rate limited, is switched off with the CMS, and reports a failure as a read failure', async () => {
    const access = testAccess('site-a');
    const limit = vi.fn(async () => null);
    const findUnique = vi.fn(() => Promise.reject(new Error('disk gone')));
    const broken = { ...access, storage: { ...access.storage, cmsGlobalSection: { ...access.storage.cmsGlobalSection, findUnique } } };

    const badKey = await read(broken, 'sidebar', { limit });
    const off = await read(access, 'footer', { isEnabled: () => false });
    const failed = await read(broken, 'footer', { log: testLogger() });

    expect(badKey.status).toBe(400);
    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(limit).not.toHaveBeenCalled();
    expect(off.status).toBe(503);
    expect(failed.status).toBe(500);
    expect(await failed.json()).toMatchObject({ error: 'Failed to read sitewide section', code: 'CMS_GLOBAL_SECTION_UPDATE' });
  });
});
