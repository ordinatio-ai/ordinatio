import { describe, expect, it, vi } from 'vitest';
import '../index';
import { getTemplate } from '../templates/registry';
import { listSections } from '../templates/sections/types';
import { MASTER_VIEW_ROUTE } from '../variations/master-view';
import { DEFAULT_CUSTOM_TEMPLATE_COLLECTION } from '../templates/custom-template-defaults';
import { captureTemplate, listSavedTemplates } from './custom-templates';
import { testAccess, testHost, testLogger } from './test-host';
import type { CmsAccess } from './host';

interface Saved {
  id: string; name: string; description: string | null; category: string; collection: string; organizationId: string;
  sourceRoute: string; createdBy: string; defaultSections: Array<{ slotName: string; component: string }>; defaultTheme: unknown;
}

const url = 'https://example.test/api/cms/custom-templates';
const post = (body: unknown) => new Request(url, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
const [hero, second] = listSections();

async function page(access: CmsAccess, organizationId: string, route: string, components: string[], extra: Record<string, unknown> = {}): Promise<string> {
  const view = await access.storage.cmsView.create<{ id: string }>({
    data: { route, title: 'Source page', template: 'default', status: 'DRAFT', organizationId, ...extra },
  });
  // Created in reverse, so creation order and section order differ.
  for (const [index, component] of [...components.entries()].reverse()) {
    await access.storage.cmsViewSlot.create({
      data: { viewId: view.id, slotName: `slot-${index}`, component, dataSource: { type: 'static' }, props: {}, sortOrder: index, createdAt: new Date(Date.UTC(2026, 0, 10 - index)) },
    });
  }
  return view.id;
}

const stored = (access: CmsAccess) => access.storage.cmsCustomTemplate.findMany<Saved>({ orderBy: { name: 'asc' } });
const capture = (access: CmsAccess, body: unknown, extra = {}) => captureTemplate(testHost(access, extra))(post(body));

describe('captureTemplate', () => {
  it('captures a page named by id: its sections in order, the reference theme, and who and where it came from', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const viewId = await page(access, 'site-a', '/about', [hero.id, second.id]);

    const response = await capture(access, { viewId, name: 'About layout', description: 'Two sections', category: 'landing' }, { log });
    const body = (await response.json()) as Saved & { themeCaptured: boolean; themeNote: string };
    const [saved] = await stored(access);

    expect(response.status).toBe(201);
    expect(DEFAULT_CUSTOM_TEMPLATE_COLLECTION).toBe('custom');
    expect(saved).toMatchObject({
      id: body.id, name: 'About layout', description: 'Two sections', category: 'landing', collection: 'custom',
      organizationId: 'site-a', sourceRoute: '/about', createdBy: 'editor-1',
    });
    expect(saved.defaultSections.map(section => [section.slotName, section.component])).toEqual([['slot-0', hero.id], ['slot-1', second.id]]);
    expect(saved.defaultTheme).toEqual(getTemplate('default')?.defaultTheme);
    expect(body).toMatchObject({ themeCaptured: false, themeNote: 'Colors/fonts were reused from a reference template, not read from the live page — review and adjust if needed.' });
    expect(log.notes).toEqual([{
      level: 'info', message: 'Custom template captured',
      context: { route: 'POST /api/cms/custom-templates', templateId: body.id, sourceViewId: viewId, sourceRoute: '/about', sectionCount: 2 },
    }]);
  });

  it('captures a page named by its address, trimmed, with the collection the caller chose', async () => {
    const access = testAccess('site-a');
    const viewId = await page(access, 'site-a', '/custom', [hero.id]);
    await page(access, 'site-b', '/custom', [hero.id, second.id]);

    const response = await capture(access, { route: '  /custom  ', name: 'Custom layout', category: 'landing', collection: 'house' });
    const [saved] = await stored(access);

    expect(response.status).toBe(201);
    expect(saved).toMatchObject({ sourceRoute: '/custom', collection: 'house', description: null, organizationId: 'site-a' });
    expect(saved.defaultSections).toHaveLength(1);
    expect(await access.storage.cmsView.findFirst<{ id: string }>({ where: { route: '/custom', organizationId: 'site-a' } })).toMatchObject({ id: viewId });
  });

  it.each([
    ['neither a page id nor an address', { name: 'T', category: 'landing' }, 'viewId'],
    ['both a page id and an address', { viewId: 'v', route: '/a', name: 'T', category: 'landing' }, 'viewId'],
    ['no name', { viewId: 'v', category: 'landing' }, 'name'],
    ['a name over 200 characters', { viewId: 'v', name: 'n'.repeat(201), category: 'landing' }, 'name'],
    ['a category that does not exist', { viewId: 'v', name: 'T', category: 'made-up' }, 'category'],
    ['a collection over 100 characters', { viewId: 'v', name: 'T', category: 'landing', collection: 'c'.repeat(101) }, 'collection'],
  ])('refuses %s with the field named, and saves nothing', async (_label, body, field) => {
    const access = testAccess('site-a');
    const response = await capture(access, body);
    const answer = (await response.json()) as { error: string; details: Array<{ path: string[] }> };

    expect(response.status).toBe(400);
    expect(answer.error).toBe('Validation failed');
    expect(answer.details.map(issue => issue.path[0])).toContain(field);
    expect(await stored(access)).toEqual([]);
  });

  it('takes who, which site and where from the session and the page, never from the request body', async () => {
    const access = testAccess('site-a');
    const viewId = await page(access, 'site-a', '/about', [hero.id]);

    const response = await capture(access, {
      viewId, name: 'About layout', category: 'landing',
      organizationId: 'site-b', createdBy: 'someone-else', sourceRoute: '/forged', id: 'chosen-id',
      defaultTheme: { forged: true }, defaultSections: [{ slotName: 'forged', component: 'forged' }],
    });
    const [saved] = await stored(access);

    expect(response.status).toBe(201);
    expect(saved).toMatchObject({ organizationId: 'site-a', createdBy: 'editor-1', sourceRoute: '/about' });
    expect(saved.id).not.toBe('chosen-id');
    expect(saved.defaultTheme).toEqual(getTemplate('default')?.defaultTheme);
    expect(saved.defaultSections.map(section => section.slotName)).toEqual(['slot-0']);
  });

  it('refuses the master page before judging its sections', async () => {
    const access = testAccess('site-a');
    const master = await page(access, 'site-a', MASTER_VIEW_ROUTE, ['a-section-that-is-not-registered']);

    const response = await capture(access, { viewId: master, name: 'T', category: 'landing' });

    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe('CMS_348');
    expect(await stored(access)).toEqual([]);
  });

  it('answers 400 for a body that is not JSON, logging that it happened but not what was sent', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const response = await capture(access, 'this is not json', { log });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Invalid JSON body' });
    expect(log.errors).toEqual([]);
    expect(log.notes).toEqual([{ level: 'warn', message: 'Template capture: request body was not JSON', context: { route: 'POST /api/cms/custom-templates', reason: 'SyntaxError' } }]);
    expect(JSON.stringify(log.notes)).not.toContain('this is not');
    expect(await stored(access)).toEqual([]);
  });

  it('answers 404 with CMS_342 for an unknown page or another site\'s, by id or by address alike', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const theirs = await page(access, 'site-b', '/theirs', [hero.id]);

    const byId = await capture(access, { viewId: theirs, name: 'T', category: 'landing' }, { log });
    const byRoute = await capture(access, { route: '/theirs', name: 'T', category: 'landing' }, { log });
    const unknown = await capture(access, { viewId: 'no-such-page', name: 'T', category: 'landing' }, { log });
    const body = (await byRoute.json()) as { error: string; code: string; ref: string };

    expect([byId.status, byRoute.status, unknown.status]).toEqual([404, 404, 404]);
    expect(body).toMatchObject({ error: 'Page not found', code: 'CMS_342' });
    expect(log.notes).toHaveLength(3);
    expect(log.notes[1]).toEqual({ level: 'warn', message: 'Template capture: source view not found', context: { route: 'POST /api/cms/custom-templates', ref: body.ref } });
    expect(await stored(access)).toEqual([]);
  });

  it('refuses the master page, by its address or by its lock, with CMS_348', async () => {
    const access = testAccess('site-a');
    const master = await page(access, 'site-a', MASTER_VIEW_ROUTE, [hero.id]);
    const locked = await page(access, 'site-a', '/locked', [hero.id], { isLocked: true });

    const byRoute = await capture(access, { viewId: master, name: 'T', category: 'landing' });
    const byLock = await capture(access, { viewId: locked, name: 'T', category: 'landing' });
    const body = (await byLock.json()) as { error: string; code: string; ref: string };

    expect([byRoute.status, byLock.status]).toEqual([400, 400]);
    expect(body).toMatchObject({ error: 'The master showcase view cannot be captured as a template', code: 'CMS_348' });
    expect(body.ref).toMatch(/^CMS_348-/);
    expect(await stored(access)).toEqual([]);
  });

  it('answers 400 with CMS_343 and names what is wrong when a section cannot be captured', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const viewId = await page(access, 'site-a', '/odd', [hero.id, 'a-section-that-is-not-registered']);

    const response = await capture(access, { viewId, name: 'T', category: 'landing' }, { log });
    const body = (await response.json()) as { error: string; code: string; ref: string; failures: unknown[] };

    expect(response.status).toBe(400);
    expect(body).toMatchObject({ error: 'Could not capture this page into a template', code: 'CMS_343' });
    expect(body.failures.length).toBeGreaterThan(0);
    expect(JSON.stringify(body.failures)).toContain('a-section-that-is-not-registered');
    expect(log.notes).toEqual([{ level: 'warn', message: 'Template capture: structural self-check failed', context: { route: 'POST /api/cms/custom-templates', ref: body.ref, failureCount: body.failures.length } }]);
    expect(await stored(access)).toEqual([]);
  });

  it('answers 409 with CMS_344 for a name this site already uses, and lets another site use it', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const mine = await page(access, 'site-a', '/a', [hero.id]);
    const theirs = await page(access, 'site-b', '/b', [hero.id]);

    const first = await capture(access, { viewId: mine, name: 'Shared name', category: 'landing' });
    const other = await capture({ ...access, organizationId: 'site-b' }, { viewId: theirs, name: 'Shared name', category: 'landing' });
    const again = await capture(access, { viewId: mine, name: 'Shared name', category: 'landing' }, { log });
    const body = (await again.json()) as { error: string; code: string; ref: string };

    expect([first.status, other.status, again.status]).toEqual([201, 201, 409]);
    expect(body).toMatchObject({ error: 'A custom template with this name already exists', code: 'CMS_344' });
    expect(log.notes).toEqual([{ level: 'warn', message: 'Template capture: name conflict', context: { route: 'POST /api/cms/custom-templates', ref: body.ref } }]);
    expect(log.errors).toEqual([]);
    expect((await stored(access)).map(row => row.organizationId).sort()).toEqual(['site-a', 'site-b']);
  });

  it.each([
    ['a uniqueness clash on something other than the name', Object.assign(new Error('unique'), { code: 'P2002', meta: { target: ['sourceRoute'] } })],
    ['a uniqueness clash that does not say which columns', Object.assign(new Error('unique'), { code: 'P2002' })],
    ['any other storage failure', new Error('disk gone')],
  ])('reports %s as a failure under CMS_345, not as a name conflict', async (_label, thrown) => {
    const access = testAccess('site-a');
    const log = testLogger();
    const viewId = await page(access, 'site-a', '/a', [hero.id]);
    const broken = { ...access, storage: { ...access.storage, cmsCustomTemplate: { ...access.storage.cmsCustomTemplate, create: () => Promise.reject(thrown) } } };

    const response = await capture(broken, { viewId, name: 'T', category: 'landing' }, { log });

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ error: 'Failed to capture template', code: 'CMS_345' });
    expect(log.errors).toHaveLength(1);
    expect(log.notes).toEqual([]);
  });

  it('recognises a name clash however the storage names the columns', async () => {
    const access = testAccess('site-a');
    const viewId = await page(access, 'site-a', '/a', [hero.id]);
    const clash = (meta: unknown) => ({ ...access, storage: { ...access.storage, cmsCustomTemplate: { ...access.storage.cmsCustomTemplate, create: () => Promise.reject(Object.assign(new Error('unique'), { code: 'P2002', meta })) } } });

    const asList = await capture(clash({ target: ['name', 'organizationId'] }), { viewId, name: 'T', category: 'landing' });
    const fromDriver = await capture(clash({ driverAdapterError: { cause: { constraint: { fields: ['"name"', '"organizationId"'] } } } }), { viewId, name: 'T', category: 'landing' });

    expect(asList.status).toBe(409);
    expect(fromDriver.status).toBe(409);
    expect((await fromDriver.json()).code).toBe('CMS_344');
  });

  it('asks the capture switch after the CMS switch and before the limit, and answers 400 while it is off', async () => {
    const access = testAccess('site-a');
    const viewId = await page(access, 'site-a', '/a', [hero.id]);
    const limit = vi.fn(async () => null);
    const body = { viewId, name: 'T', category: 'landing' };

    const cmsOff = await capture(access, body, { limit, isEnabled: () => false });
    const captureOff = await capture(access, body, { limit, isEnabled: (feature: string) => feature !== 'CMS_CUSTOM_TEMPLATES' });
    const answer = (await captureOff.json()) as { error: string; code: string; ref: string };
    const on = await capture(access, body, { limit, isEnabled: () => true });

    expect(cmsOff.status).toBe(503);
    expect(captureOff.status).toBe(400);
    expect(answer).toMatchObject({ error: 'Self-service template capture requires the CMS_CUSTOM_TEMPLATES feature', code: 'FEATURE_DISABLED' });
    expect(answer.ref).toMatch(/^FEATURE_DISABLED-\d{8}T\d{9}$/);
    expect(on.status).toBe(201);
    expect(limit).toHaveBeenCalledTimes(1);
    expect(limit).toHaveBeenCalledWith(access, 'cms-custom-template-capture', 'create');
  });
});

describe('listSavedTemplates', () => {
  it('lists the templates this site captured, ready to start a page from, and never another site\'s', async () => {
    const access = testAccess('site-a');
    await capture(access, { viewId: await page(access, 'site-a', '/a', [hero.id]), name: 'Mine', category: 'landing' });
    const other = { ...access, organizationId: 'site-b' };
    await capture(other, { viewId: await page(access, 'site-b', '/b', [hero.id]), name: 'Theirs', category: 'landing' });

    const response = await listSavedTemplates(testHost(access))(new Request(url));
    const body = (await response.json()) as { items: Array<{ name: string; defaultSections: unknown[] }> };

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(body.items.map(item => item.name)).toEqual(['Mine']);
    expect(body.items[0].defaultSections).toHaveLength(1);
  });

  it('answers an empty list for a new site, under the read limit, and fails under CMS_345', async () => {
    const access = testAccess('site-a');
    const limit = vi.fn(async () => null);
    const log = testLogger();
    const broken = { ...access, storage: { ...access.storage, cmsCustomTemplate: { ...access.storage.cmsCustomTemplate, findMany: () => Promise.reject(new Error('disk gone')) } } };

    const empty = await listSavedTemplates(testHost(access, { limit }))(new Request(url));
    const off = await listSavedTemplates(testHost(access, { isEnabled: () => false }))(new Request(url));
    const failed = await listSavedTemplates(testHost(broken, { log }))(new Request(url));

    expect(await empty.json()).toEqual({ items: [] });
    expect(limit).toHaveBeenCalledWith(access, 'cms-custom-template-list', 'read');
    expect(off.status).toBe(503);
    expect(failed.status).toBe(500);
    expect(await failed.json()).toMatchObject({ error: 'Failed to list custom templates', code: 'CMS_345' });
  });

  it('does not depend on the capture switch', async () => {
    const access = testAccess('site-a');
    const response = await listSavedTemplates(testHost(access, { isEnabled: (feature: string) => feature !== 'CMS_CUSTOM_TEMPLATES' }))(new Request(url));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ items: [] });
    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });
});
