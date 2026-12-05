import { describe, expect, it, vi } from 'vitest';
import '../index';
import { listTemplates } from '../templates/registry';
import { VERIFICATION_STATES } from '../types';
import { createView, listViews } from './views';
import { testAccess, testHost, testLogger } from './test-host';
import type { CmsAccess } from './host';

interface Slot { slotName: string; component: string; sortOrder: number; dataSource: unknown; props: unknown; viewId: string }
interface View { id: string; route: string; title: string; description: string | null; template: string; status: string; organizationId: string; metadata: unknown; slots: Slot[] }

const url = 'https://example.test/api/cms/views';
const list = async (access: CmsAccess, query = '', extra = {}) => listViews(testHost(access, extra))(new Request(`${url}${query}`));
const post = (body: unknown) => new Request(url, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
const create = (access: CmsAccess, body: unknown, extra = {}) => createView(testHost(access, extra))(post(body));
const day = (n: number) => new Date(Date.UTC(2026, 0, n));
const template = listTemplates().find(candidate => candidate.defaultSections.length > 1) ?? listTemplates()[0];

async function page(access: CmsAccess, organizationId: string, route: string, extra: Record<string, unknown> = {}): Promise<string> {
  const view = await access.storage.cmsView.create<{ id: string }>({
    data: { route, title: route, template: 'default', status: 'DRAFT', organizationId, ...extra },
  });
  return view.id;
}

const stored = (access: CmsAccess) => access.storage.cmsView.findMany<View>({ orderBy: { route: 'asc' }, include: { slots: { orderBy: { sortOrder: 'asc' } } } });

describe('listViews', () => {
  it('lists this site\'s pages, most recently changed first, each with its sections in order, and never another site\'s', async () => {
    const access = testAccess('site-a');
    const older = await page(access, 'site-a', '/older', { updatedAt: day(1) });
    await page(access, 'site-a', '/newer', { updatedAt: day(2) });
    await page(access, 'site-b', '/theirs', { updatedAt: day(3) });
    for (const [sortOrder, createdAt] of [[2, day(1)], [1, day(2)]] as const) {
      await access.storage.cmsViewSlot.create({ data: { viewId: older, slotName: `slot-${sortOrder}`, component: 'hero', sortOrder, createdAt } });
    }

    const response = await list(access);
    const body = (await response.json()) as { items: View[]; total: number };

    expect(response.status).toBe(200);
    expect(body.items.map(item => item.route)).toEqual(['/newer', '/older']);
    expect(body.total).toBe(2);
    expect(body.items[1].slots.map(slot => slot.slotName)).toEqual(['slot-1', 'slot-2']);
    expect(body.items[0].slots).toEqual([]);
  });

  it('narrows by status and by address, together and within this site', async () => {
    const access = testAccess('site-a');
    await page(access, 'site-a', '/draft', { status: 'DRAFT' });
    await page(access, 'site-a', '/live', { status: 'VERIFIED' });
    await page(access, 'site-b', '/live', { status: 'VERIFIED' });
    const routes = async (query: string) => ((await (await list(access, query)).json()) as { items: View[] }).items.map(item => item.route);

    expect(await routes('?status=VERIFIED')).toEqual(['/live']);
    expect(await routes('?route=/draft')).toEqual(['/draft']);
    expect(await routes('?status=DRAFT&route=/live')).toEqual([]);
    expect(await routes('?route=/nobody-has-this')).toEqual([]);
    expect((await routes('?status=')).sort()).toEqual(['/draft', '/live']);
  });

  it.each(['PUBLISHED', 'draft', 'toString', 'constructor', '__proto__'])('refuses the status "%s" with the list of real ones, before reading anything', async status => {
    const access = testAccess('site-a');
    const findMany = vi.fn(access.storage.cmsView.findMany);
    const watched = { ...access, storage: { ...access.storage, cmsView: { ...access.storage.cmsView, findMany } } };

    const response = await list(watched, `?status=${status}`);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Invalid status filter', validValues: ['DRAFT', 'PROPOSED', 'VERIFIED', 'STALE', 'DEPRECATED'] });
    expect(findMany).not.toHaveBeenCalled();
    expect([...VERIFICATION_STATES]).toEqual(['DRAFT', 'PROPOSED', 'VERIFIED', 'STALE', 'DEPRECATED']);
  });

  it('is switched off with the CMS, is not rate limited, and reports a storage failure under CMS_VIEW_LIST', async () => {
    const access = testAccess('site-a');
    const limit = vi.fn(async () => null);
    const log = testLogger();
    const broken = { ...access, storage: { ...access.storage, cmsView: { ...access.storage.cmsView, findMany: () => Promise.reject(new Error('disk gone')) } } };

    const ok = await list(access, '', { limit });
    const off = await list(access, '', { isEnabled: () => false });
    const failed = await list(broken, '', { log });
    const body = (await failed.json()) as { error: string; code: string; ref: string };

    expect(ok.status).toBe(200);
    expect(limit).not.toHaveBeenCalled();
    expect(off.status).toBe(503);
    expect(failed.status).toBe(500);
    expect(body).toMatchObject({ error: 'Failed to list pages', code: 'CMS_VIEW_LIST' });
    expect(body.ref).toMatch(/^CMS_VIEW_LIST-\d{8}T\d{6}$/);
    expect(log.errors[0].context).toMatchObject({ route: 'GET /api/cms/views', code: 'CMS_VIEW_LIST', ref: body.ref, error: 'disk gone' });
  });
});

describe('createView', () => {
  it('creates a draft page for this site with the template\'s sections in the template\'s order', async () => {
    const access = testAccess('site-a');
    const log = testLogger();

    const response = await create(access, { title: 'About us', route: '/about', description: 'Who we are', template: template.id, metadata: { seo: { title: 'About' } } }, { log });
    const body = (await response.json()) as View;
    const [saved] = await stored(access);

    expect(response.status).toBe(201);
    expect(saved).toMatchObject({ id: body.id, title: 'About us', route: '/about', description: 'Who we are', template: template.id, status: 'DRAFT', organizationId: 'site-a', metadata: { seo: { title: 'About' } } });
    expect(template.defaultSections.length).toBeGreaterThan(1);
    expect(saved.slots.map(slot => [slot.slotName, slot.component, slot.sortOrder])).toEqual(template.defaultSections.map((section, index) => [section.slotName, section.component, index]));
    expect(body.slots.map(slot => slot.slotName)).toEqual(template.defaultSections.map(section => section.slotName));
    expect(saved.slots.every(slot => slot.viewId === body.id)).toBe(true);
    expect(log.notes).toEqual([{ level: 'info', message: 'CMS view created', context: { route: 'POST /api/cms/views', viewId: body.id, template: template.id, pageRoute: '/about' } }]);
  });

  it('gives each section the data source its template asks for, and none where it asks for none', async () => {
    const access = testAccess('site-a');
    await create(access, { title: 'T', route: '/t', template: template.id });
    const [saved] = await stored(access);
    const expected = template.defaultSections.map(section => (section.expectedDataSource !== 'none' ? { type: section.expectedDataSource, config: {} } : null));

    expect(saved.slots.map(slot => slot.dataSource ?? null)).toEqual(expected);
    expect(saved.slots.every(slot => slot.props === null || slot.props === undefined)).toBe(true);
    expect(saved.description).toBeNull();
    expect(saved.metadata ?? null).toBeNull();
  });

  it('sends storage exactly the page and sections it means to: absent values left out, never written as null', async () => {
    const access = testAccess('site-a');
    const saved = await access.storage.cmsCustomTemplate.create<{ id: string }>({
      data: {
        organizationId: 'site-a', name: 'Mixed', description: null, category: 'landing', collection: 'custom', defaultTheme: {}, sourceRoute: '/source',
        defaultSections: [
          { slotName: 'with-data', component: template.defaultSections[0].component, expectedDataSource: 'static', required: true },
          { slotName: 'without-data', component: template.defaultSections[0].component, expectedDataSource: 'none', required: true },
        ],
      },
    });
    const sent: Array<Record<string, unknown>> = [];
    const recording = {
      ...access,
      storage: {
        ...access.storage,
        cmsView: {
          ...access.storage.cmsView,
          create: (args: Record<string, unknown>) => {
            sent.push(args);
            return access.storage.cmsView.create(args);
          },
        },
      },
    };

    const response = await create(recording as CmsAccess, { title: 'Plain', route: '/plain', template: saved.id });

    expect(response.status).toBe(201);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toStrictEqual({
      data: {
        title: 'Plain',
        route: '/plain',
        description: null,
        template: saved.id,
        status: 'DRAFT',
        metadata: undefined,
        organizationId: 'site-a',
        slots: {
          create: [
            { slotName: 'with-data', component: template.defaultSections[0].component, dataSource: { type: 'static', config: {} }, props: undefined, sortOrder: 0 },
            { slotName: 'without-data', component: template.defaultSections[0].component, dataSource: undefined, props: undefined, sortOrder: 1 },
          ],
        },
      },
      include: { slots: { orderBy: { sortOrder: 'asc' } } },
    });
  });

  it('can start a page from a template this site saved, and not from another site\'s', async () => {
    const access = testAccess('site-a');
    const savedTemplate = (organizationId: string) => access.storage.cmsCustomTemplate.create<{ id: string }>({
      data: { organizationId, name: `Saved by ${organizationId}`, description: null, category: 'landing', collection: 'custom', defaultSections: [{ slotName: 'only', component: template.defaultSections[0].component, expectedDataSource: 'static', required: true }], defaultTheme: {}, sourceRoute: '/source' },
    });
    const mine = await savedTemplate('site-a');
    const theirs = await savedTemplate('site-b');

    const own = await create(access, { title: 'Mine', route: '/from-mine', template: mine.id });
    const foreign = await create(access, { title: 'Theirs', route: '/from-theirs', template: theirs.id });
    const answer = (await foreign.json()) as { error: string; code: string; validValues: string[] };

    expect(own.status).toBe(201);
    expect(((await own.json()) as View).slots.map(slot => slot.slotName)).toEqual(['only']);
    expect(foreign.status).toBe(400);
    expect(answer).toMatchObject({ error: 'Unknown template', code: 'CMS_VIEW_TEMPLATE_UNKNOWN' });
    expect(answer.validValues).toEqual([...listTemplates().map(candidate => candidate.id), mine.id]);
    expect((await stored(access)).map(view => view.route)).toEqual(['/from-mine']);
  });

  it('creates the home page at "/" and refuses a second one', async () => {
    const access = testAccess('site-a');

    const first = await create(access, { title: 'Home', route: '/', template: 'default' });
    const second = await create(access, { title: 'Home again', route: '/', template: 'default' });

    expect(first.status).toBe(201);
    expect(((await first.json()) as { route: string }).route).toBe('/');
    expect(second.status).toBe(409);
    expect((await stored(access)).map(view => view.route)).toEqual(['/']);
    expect((await create(testAccess('site-b'), { title: 'Home', route: '/', template: 'default' })).status).toBe(201);
  });

  it.each([
    ['no title', { route: '/a', template: 'default' }, 'title'],
    ['an address with capitals', { title: 'T', route: '/About', template: 'default' }, 'route'],
    ['an address with no leading slash', { title: 'T', route: 'about', template: 'default' }, 'route'],
    ['an address ending in a slash', { title: 'T', route: '/about/', template: 'default' }, 'route'],
    ['an address ending in a hyphen', { title: 'T', route: '/about-', template: 'default' }, 'route'],
    ['an address with an empty segment', { title: 'T', route: '/about//us', template: 'default' }, 'route'],
    ['a bare double slash', { title: 'T', route: '//', template: 'default' }, 'route'],
    ['a slash then a hyphen', { title: 'T', route: '/-', template: 'default' }, 'route'],
    ['an address with a space', { title: 'T', route: '/ ', template: 'default' }, 'route'],
    ['no template', { title: 'T', route: '/a' }, 'template'],
    ['metadata that is not an object', { title: 'T', route: '/a', template: 'default', metadata: 'x' }, 'metadata'],
  ])('refuses %s with the field named, and creates nothing', async (_label, body, field) => {
    const access = testAccess('site-a');
    const response = await create(access, body);
    const answer = (await response.json()) as { error: string; details: Array<{ path: string[] }> };

    expect(response.status).toBe(400);
    expect(answer.error).toBe('Validation failed');
    expect(answer.details.map(issue => issue.path[0])).toContain(field);
    expect(await stored(access)).toEqual([]);
  });

  it('answers 409 with CMS_246 for an address this site already uses, and lets another site use it', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    await page(access, 'site-b', '/about');

    const first = await create(access, { title: 'About', route: '/about', template: 'default' }, { log });
    const again = await create(access, { title: 'About again', route: '/about', template: 'default' }, { log });
    const body = (await again.json()) as { error: string; code: string; ref: string };

    expect([first.status, again.status]).toEqual([201, 409]);
    expect(body).toMatchObject({ error: 'A page with this route already exists', code: 'CMS_246' });
    expect(body.ref).toMatch(/^CMS_246-/);
    expect(log.notes.map(entry => entry.message)).toEqual(['CMS view created']);
    expect((await stored(access)).map(view => `${view.route} ${view.organizationId}`).sort()).toEqual(['/about site-a', '/about site-b']);
  });

  it('answers the same 409 when two requests pass the check together and the storage refuses the second', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const clash = Object.assign(new Error('unique'), { code: 'P2002', meta: { driverAdapterError: { cause: { constraint: { fields: ['"route"', '"organizationId"'] } } } } });
    const racing = { ...access, storage: { ...access.storage, cmsView: { ...access.storage.cmsView, create: () => Promise.reject(clash) } } };

    const response = await create(racing, { title: 'About', route: '/about', template: 'default' }, { log });
    const body = (await response.json()) as { error: string; code: string; ref: string };

    expect(response.status).toBe(409);
    expect(body).toMatchObject({ error: 'A page with this route already exists', code: 'CMS_246' });
    expect(log.notes).toEqual([{ level: 'warn', message: 'CMS view route conflict', context: { route: 'POST /api/cms/views', ref: body.ref } }]);
    expect(log.errors).toEqual([]);
  });

  it.each([
    ['a uniqueness clash among the page\'s sections', Object.assign(new Error('unique'), { code: 'P2002', meta: { target: ['viewId', 'slotName'] } })],
    ['a uniqueness clash that does not say which columns', Object.assign(new Error('unique'), { code: 'P2002' })],
    ['any other storage failure', new Error('disk gone')],
  ])('reports %s as a failure under CMS_VIEW_CREATE, not as a taken address', async (_label, thrown) => {
    const access = testAccess('site-a');
    const log = testLogger();
    const broken = { ...access, storage: { ...access.storage, cmsView: { ...access.storage.cmsView, create: () => Promise.reject(thrown) } } };

    const response = await create(broken, { title: 'About', route: '/about', template: 'default' }, { log });
    const body = (await response.json()) as { error: string; code: string; ref: string };

    expect(response.status).toBe(500);
    expect(body).toMatchObject({ error: 'Failed to create page', code: 'CMS_VIEW_CREATE' });
    expect(body.ref).toMatch(/^CMS_VIEW_CREATE-\d{8}T\d{6}$/);
    expect(log.notes).toEqual([]);
  });

  it('takes the site from the session, never from the request body', async () => {
    const access = testAccess('site-a');
    const response = await create(access, { title: 'T', route: '/t', template: 'default', organizationId: 'site-b', status: 'VERIFIED', id: 'chosen-id', isLocked: true, slots: { create: [{ slotName: 'forged', component: 'forged', sortOrder: 0 }] } });
    const [saved] = await stored(access);

    expect(response.status).toBe(201);
    expect(saved).toMatchObject({ organizationId: 'site-a', status: 'DRAFT' });
    expect(saved.id).not.toBe('chosen-id');
    expect((saved as unknown as { isLocked: boolean }).isLocked).toBe(false);
    expect(saved.slots.map(slot => slot.slotName)).not.toContain('forged');
  });

  it('asks the host\'s limit before reading the request, under the create bucket; is switched off with the CMS', async () => {
    const access = testAccess('site-a');
    const limit = vi.fn(async () => new Response(null, { status: 429 }));
    const request = post({ title: 'T', route: '/t', template: 'default' });

    const limited = await createView(testHost(access, { limit }))(request);
    const off = await create(access, { title: 'T', route: '/t', template: 'default' }, { isEnabled: () => false });

    expect(limited.status).toBe(429);
    expect(limit).toHaveBeenCalledWith(access, 'cms-view-create', 'create');
    expect(request.bodyUsed).toBe(false);
    expect(off.status).toBe(503);
    expect(await stored(access)).toEqual([]);
  });
});
