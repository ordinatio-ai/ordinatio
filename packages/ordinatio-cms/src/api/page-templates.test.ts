import { describe, expect, it, vi } from 'vitest';
import '../index';
import { deletePageTemplate, listPageTemplates, savePageTemplate } from './page-templates';
import { testAccess, testHost, testLogger } from './test-host';
import type { CmsAccess } from './host';

interface Template { id: string; name: string; description: string | null; slots: Array<Record<string, unknown>>; organizationId: string }

const url = 'https://example.test/api/cms/page-templates';
const post = (body: unknown) => new Request(url, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
const del = (id: string) => new Request(`${url}/${id}`, { method: 'DELETE' });

// Each section is created a day after the one before, so creation order and section order can differ.
async function page(access: CmsAccess, organizationId: string, slots: Array<{ slotName: string; sortOrder: number; component?: string }>): Promise<string> {
  const view = await access.storage.cmsView.create<{ id: string }>({
    data: { route: `/page-${organizationId}-${slots.length}`, title: 'Source page', template: 'default', status: 'DRAFT', organizationId },
  });
  for (const [index, slot] of slots.entries()) {
    const createdAt = new Date(Date.UTC(2026, 0, index + 1));
    await access.storage.cmsViewSlot.create({
      data: { viewId: view.id, component: 'hero', dataSource: { type: 'static' }, props: { heading: slot.slotName }, createdAt, ...slot },
    });
  }
  return view.id;
}

const template = (access: CmsAccess, organizationId: string, name: string, createdAt?: Date) =>
  access.storage.cmsPageTemplate.create<Template>({ data: { name, slots: [], organizationId, ...(createdAt ? { createdAt } : {}) } });

const stored = (access: CmsAccess) => access.storage.cmsPageTemplate.findMany<Template>({ orderBy: { name: 'asc' } });

describe('listPageTemplates', () => {
  it('lists this site\'s templates newest first, and never another site\'s', async () => {
    const access = testAccess('site-a');
    await template(access, 'site-a', 'Older', new Date('2026-01-01T00:00:00Z'));
    await template(access, 'site-a', 'Newer', new Date('2026-02-01T00:00:00Z'));
    await template(access, 'site-b', 'Theirs', new Date('2026-03-01T00:00:00Z'));

    const response = await listPageTemplates(testHost(access))(new Request(url));
    const body = (await response.json()) as { items: Template[] };

    expect(response.status).toBe(200);
    expect(body.items.map(item => item.name)).toEqual(['Newer', 'Older']);
    expect(Object.keys(body)).toEqual(['items']);
  });

  it('answers an empty list for a new site, is switched off with the CMS, and fails under CMS_244', async () => {
    const empty = await listPageTemplates(testHost())(new Request(url));
    const off = await listPageTemplates(testHost(testAccess(), { isEnabled: () => false }))(new Request(url));
    const access = testAccess();
    const broken = { ...access, storage: { ...access.storage, cmsPageTemplate: { ...access.storage.cmsPageTemplate, findMany: () => Promise.reject(new Error('disk gone')) } } };
    const failed = await listPageTemplates(testHost(broken, { log: testLogger() }))(new Request(url));

    expect(await empty.json()).toEqual({ items: [] });
    expect(off.status).toBe(503);
    expect(failed.status).toBe(500);
    expect(await failed.json()).toMatchObject({ error: 'Failed to list page templates', code: 'CMS_244' });
  });
});

describe('savePageTemplate', () => {
  it('saves a page\'s sections in order as a named template, carrying none of the page\'s own ids', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const viewId = await page(access, 'site-a', [{ slotName: 'second', sortOrder: 2 }, { slotName: 'first', sortOrder: 1 }]);

    const response = await savePageTemplate(testHost(access, { log }))(post({ viewId, name: 'Landing', description: 'Two sections' }));
    const body = (await response.json()) as Template;
    const [saved] = await stored(access);

    expect(response.status).toBe(201);
    expect(body).toMatchObject({ name: 'Landing', description: 'Two sections', organizationId: 'site-a' });
    expect(saved.id).toBe(body.id);
    expect(saved.slots).toEqual([
      { slotName: 'first', component: 'hero', props: { heading: 'first' }, sortOrder: 1 },
      { slotName: 'second', component: 'hero', props: { heading: 'second' }, sortOrder: 2 },
    ]);
    expect(log.notes).toEqual([
      { level: 'info', message: 'Page template saved', context: { route: 'POST /api/cms/page-templates', templateId: body.id, sourceViewId: viewId, slotCount: 2 } },
    ]);
  });

  it('answers a null description when none was given', async () => {
    const access = testAccess('site-a');
    const viewId = await page(access, 'site-a', [{ slotName: 'only', sortOrder: 0 }]);

    const response = await savePageTemplate(testHost(access))(post({ viewId, name: 'Bare' }));

    expect(response.status).toBe(201);
    expect(((await response.json()) as Template).description).toBeNull();
    expect((await stored(access))[0].description).toBeNull();
  });

  it.each([
    ['no name', { viewId: 'v' }, 'name'],
    ['an empty name', { viewId: 'v', name: '' }, 'name'],
    ['a name over 300 characters', { viewId: 'v', name: 'n'.repeat(301) }, 'name'],
    ['no page', { name: 'Landing' }, 'viewId'],
    ['a description over 2000 characters', { viewId: 'v', name: 'Landing', description: 'd'.repeat(2001) }, 'description'],
  ])('refuses %s with the field named, and saves nothing', async (_label, body, field) => {
    const access = testAccess('site-a');
    const response = await savePageTemplate(testHost(access))(post(body));
    const answer = (await response.json()) as { error: string; details: Array<{ path: string[] }> };

    expect(response.status).toBe(400);
    expect(answer.error).toBe('Validation failed');
    expect(answer.details.map(issue => issue.path[0])).toEqual([field]);
    expect(await stored(access)).toEqual([]);
  });

  it('answers 404 with CMS_240 for a page that does not exist or belongs to another site', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const theirs = await page(access, 'site-b', [{ slotName: 'hero', sortOrder: 0 }]);
    const handler = savePageTemplate(testHost(access, { log }));

    const missing = await handler(post({ viewId: 'no-such-page', name: 'Landing' }));
    const foreign = await handler(post({ viewId: theirs, name: 'Landing' }));
    const body = (await foreign.json()) as { error: string; code: string; ref: string };

    expect(missing.status).toBe(404);
    expect(foreign.status).toBe(404);
    expect(body).toMatchObject({ error: 'Page not found', code: 'CMS_240' });
    expect(body.ref).toMatch(/^CMS_240-\d{8}T\d{6}$/);
    expect(log.notes.at(-1)).toEqual({ level: 'warn', message: 'Save-as-template: source view not found', context: { route: 'POST /api/cms/page-templates', ref: body.ref } });
    expect(await stored(access)).toEqual([]);
  });

  it('answers 400 with CMS_241 for a page with no sections', async () => {
    const access = testAccess('site-a');
    const viewId = await page(access, 'site-a', []);

    const log = testLogger();
    const response = await savePageTemplate(testHost(access, { log }))(post({ viewId, name: 'Empty' }));
    const body = (await response.json()) as { error: string; code: string; ref: string };

    expect(response.status).toBe(400);
    expect(body).toMatchObject({ error: 'Page has no sections — add sections before saving as template', code: 'CMS_241' });
    expect(body.ref).toMatch(/^CMS_241-/);
    expect(log.notes).toEqual([{ level: 'warn', message: 'Save-as-template: view has no slots', context: { route: 'POST /api/cms/page-templates', ref: body.ref } }]);
    expect(await stored(access)).toEqual([]);
  });

  it('answers 409 with CMS_245 for a name this site already uses, and lets another site use it', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const viewId = await page(access, 'site-a', [{ slotName: 'hero', sortOrder: 0 }]);
    await template(access, 'site-b', 'Landing');
    const handler = savePageTemplate(testHost(access, { log }));

    const first = await handler(post({ viewId, name: 'Landing' }));
    const second = await handler(post({ viewId, name: 'Landing' }));
    const body = (await second.json()) as { error: string; code: string; ref: string };

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(body).toMatchObject({ error: 'A template with this name already exists', code: 'CMS_245' });
    expect(log.notes.at(-1)).toEqual({ level: 'warn', message: 'Page template name conflict', context: { route: 'POST /api/cms/page-templates', ref: body.ref } });
    expect(log.errors).toEqual([]);
    expect((await stored(access)).map(row => row.organizationId).sort()).toEqual(['site-a', 'site-b']);
  });

  it('asks the host\'s limit before reading the request, under the create bucket', async () => {
    const access = testAccess('site-a');
    const limit = vi.fn(async () => new Response(null, { status: 429 }));
    const request = post('this is not json');

    const response = await savePageTemplate(testHost(access, { limit }))(request);

    expect(response.status).toBe(429);
    expect(limit).toHaveBeenCalledWith(access, 'cms-page-template-create', 'create');
    expect(request.bodyUsed).toBe(false);
  });

  it('is switched off with the CMS, and reports an unreadable body or a storage failure under CMS_244', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const viewId = await page(access, 'site-a', [{ slotName: 'hero', sortOrder: 0 }]);
    const broken = { ...access, storage: { ...access.storage, cmsPageTemplate: { ...access.storage.cmsPageTemplate, create: () => Promise.reject(new Error('disk gone')) } } };

    const off = await savePageTemplate(testHost(access, { isEnabled: () => false }))(post({ viewId, name: 'Landing' }));
    const unreadable = await savePageTemplate(testHost(access, { log }))(post('this is not json'));
    const failed = await savePageTemplate(testHost(broken, { log }))(post({ viewId, name: 'Landing' }));

    expect(off.status).toBe(503);
    expect(unreadable.status).toBe(400);
    expect(await unreadable.json()).toMatchObject({ code: 'INVALID_JSON' });
    expect(failed.status).toBe(500);
    expect(await failed.json()).toMatchObject({ error: 'Failed to save page template', code: 'CMS_244' });
    expect(log.errors.map(entry => entry.context?.code)).toEqual(['CMS_244']);
    expect(log.errors[0].context?.error).toBe('disk gone');
  });
});

describe('deletePageTemplate', () => {
  it('deletes this site\'s template and answers 204 with no body', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const mine = await template(access, 'site-a', 'Mine');
    await template(access, 'site-a', 'Kept');

    const response = await deletePageTemplate(testHost(access, { log }))(del(mine.id), { id: mine.id });

    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect((await stored(access)).map(row => row.name)).toEqual(['Kept']);
    expect(log.notes).toEqual([{ level: 'info', message: 'Page template deleted', context: { route: `DELETE /api/cms/page-templates/${mine.id}`, templateId: mine.id } }]);
  });

  it('answers 404 with CMS_242 for a missing id or another site\'s template, and deletes nothing', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const theirs = await template(access, 'site-b', 'Theirs');
    await template(access, 'site-a', 'Mine');
    const handler = deletePageTemplate(testHost(access, { log }));

    const missing = await handler(del('nope'), { id: 'nope' });
    const foreign = await handler(del(theirs.id), { id: theirs.id });
    const noParams = await handler(del('x'));
    const emptyId = await handler(del(''), { id: '' });
    const body = (await foreign.json()) as { error: string; code: string; ref: string };

    expect([missing.status, foreign.status, noParams.status, emptyId.status]).toEqual([404, 404, 404, 404]);
    expect(body).toMatchObject({ error: 'Template not found', code: 'CMS_242' });
    expect(log.notes).toHaveLength(4);
    expect(log.notes.every(entry => entry.level === 'warn' && entry.message === 'Template delete: not found under caller org')).toBe(true);
    expect(log.errors).toEqual([]);
    expect((await stored(access)).map(row => row.name)).toEqual(['Mine', 'Theirs']);
  });

  it('is switched off with the CMS, and reports a failed delete under CMS_243', async () => {
    const access = testAccess('site-a');
    const log = testLogger();
    const mine = await template(access, 'site-a', 'Mine');
    const broken = { ...access, storage: { ...access.storage, cmsPageTemplate: { ...access.storage.cmsPageTemplate, delete: () => Promise.reject(new Error('disk gone')) } } };

    const off = await deletePageTemplate(testHost(access, { isEnabled: () => false }))(del(mine.id), { id: mine.id });
    const failed = await deletePageTemplate(testHost(broken, { log }))(del(mine.id), { id: mine.id });
    const body = (await failed.json()) as { error: string; code: string; ref: string };

    expect(off.status).toBe(503);
    expect(failed.status).toBe(500);
    expect(body).toMatchObject({ error: 'Failed to delete page template', code: 'CMS_243' });
    expect(log.errors[0].context).toMatchObject({ code: 'CMS_243', ref: body.ref, error: 'disk gone' });
    expect((await stored(access)).map(row => row.name)).toEqual(['Mine']);
  });
});
