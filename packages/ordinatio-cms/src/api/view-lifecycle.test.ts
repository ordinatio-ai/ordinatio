import { describe, expect, it } from 'vitest';
import type { CmsAccess, CmsContentChange } from './host';
import { testAccess, testHost, testLogger } from './test-host';
import { changeViewStatus } from './view-lifecycle';

interface Page { id: string; route: string; status: string; publishedAt: Date | null; slots: Array<{ slotName: string }> }

const act = (access: CmsAccess, id: string, body: unknown, extra = {}) =>
  changeViewStatus(testHost(access, extra))(
    new Request(`https://example.test/api/cms/views/${id}`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }),
    { id },
  );

const answer = async (response: Response) => (await response.json()) as Record<string, any>;

const page = (access: CmsAccess, overrides: Record<string, unknown> = {}) =>
  access.storage.cmsView.create<{ id: string }>({
    data: {
      title: 'About', route: '/about', template: 'basic', status: 'DRAFT', organizationId: access.organizationId,
      slots: { create: [{ slotName: 'hero', component: 'hero-feature', sortOrder: 0, props: { imageAssetId: 'img' } }] },
      ...overrides,
    },
  });

const stored = (access: CmsAccess, id: string) => access.storage.cmsView.findFirst<Page>({ where: { id } });

describe('changeViewStatus', () => {
  it('publishes: verified, stamped with the time, answered with the page and its sections', async () => {
    const access = testAccess();
    const view = await page(access);

    const response = await act(access, view.id, { action: 'publish' });
    const body = (await answer(response)) as unknown as Page;

    expect(response.status).toBe(200);
    expect(body.status).toBe('VERIFIED');
    expect(body.publishedAt).toBeTruthy();
    expect(body.slots.map(slot => slot.slotName)).toEqual(['hero']);
  });

  it('archives and returns to draft, which also clears the publishing time', async () => {
    const access = testAccess();
    const view = await page(access);
    await act(access, view.id, { action: 'publish' });

    expect((await answer(await act(access, view.id, { action: 'archive' }))).status).toBe('DEPRECATED');
    await act(access, view.id, { action: 'publish' });
    const draft = await answer(await act(access, view.id, { action: 'draft' }));

    expect(draft.status).toBe('DRAFT');
    expect(draft.publishedAt ?? null).toBeNull();
  });

  it('makes the images of a published page public, and only when publishing', async () => {
    const access = testAccess();
    await access.storage.cmsAsset.create({ data: { id: 'img', filename: 'a.png', mimeType: 'image/png', size: 1, storageUrl: 'u', organizationId: 'site-a', isPublic: false } });
    const view = await page(access);
    const flag = async () => (await access.storage.cmsAsset.findFirst<{ isPublic: boolean }>({ where: { id: 'img' } }))!.isPublic;

    await act(access, view.id, { action: 'draft' });
    await act(access, view.id, { action: 'archive' });
    expect(await flag()).toBe(false);

    await act(access, view.id, { action: 'publish' });
    expect(await flag()).toBe(true);
  });

  it('names the site in its own write filter, not only in the lookup before it', async () => {
    const access = testAccess('site-a');
    const view = await page(access);
    const filters: Array<Record<string, unknown>> = [];
    const real = access.storage.cmsView.updateMany;
    access.storage.cmsView.updateMany = args => { filters.push(args.where as Record<string, unknown>); return real(args); };

    await act(access, view.id, { action: 'archive' });

    expect(filters).toEqual([{ id: view.id, organizationId: 'site-a' }]);
  });

  it('looks for images to publish only when publishing', async () => {
    const access = testAccess();
    const view = await page(access);
    const log = testLogger();

    await act(access, view.id, { action: 'archive' }, { log });
    await act(access, view.id, { action: 'draft' }, { log });

    expect(log.notes.map(entry => entry.message)).not.toContain('CMS view publish marked referenced assets public');
    expect(log.notes.filter(entry => entry.level === 'warn')).toEqual([]);
  });

  it('still answers 200 when marking the images fails, since the page is already published', async () => {
    const access = testAccess();
    const view = await page(access);
    const log = testLogger();
    access.storage.cmsAsset.updateMany = async () => { throw new Error('write conflict'); };

    const response = await act(access, view.id, { action: 'publish' }, { log });

    expect(response.status).toBe(200);
    expect((await stored(access, view.id))!.status).toBe('VERIFIED');
    expect(log.errors).toHaveLength(1);
  });

  it('tells the host which address changed, for every action', async () => {
    const access = testAccess();
    const view = await page(access, { route: '/spoke' });
    const seen: CmsContentChange[] = [];

    for (const action of ['publish', 'archive', 'draft']) await act(access, view.id, { action }, { contentChanged: (_: unknown, change: CmsContentChange) => { seen.push(change); } });

    expect(seen).toEqual(Array(3).fill({ scope: 'page', route: '/spoke' }));
  });

  it('refuses the master page and any locked page with 409, before reading the body, changing nothing', async () => {
    const access = testAccess();
    const master = await page(access, { route: '/_guide' });
    const locked = await page(access, { route: '/locked', isLocked: true });

    for (const view of [master, locked]) {
      const response = await act(access, view.id, 'not json');
      expect(response.status).toBe(409);
      expect((await answer(response)).code).toBe('CMS_259');
      expect((await stored(access, view.id))!.status).toBe('DRAFT');
    }
  });

  it('answers 404 for another site\'s page, an unknown page, and no page, writing nothing', async () => {
    const access = testAccess('site-a');
    const theirs = await page(access, { route: '/theirs', organizationId: 'site-b' });
    const mine = await page(access);

    const responses = [await act(access, theirs.id, { action: 'publish' }), await act(access, 'nope', { action: 'publish' }),
      await changeViewStatus(testHost(access))(new Request('https://example.test/api/cms/views', { method: 'POST', body: JSON.stringify({ action: 'publish' }) }))];

    for (const response of responses) {
      expect(response.status).toBe(404);
      expect((await answer(response)).code).toBe('CMS_VIEW_NOT_FOUND');
    }
    for (const row of [theirs, mine]) expect((await stored(access, row.id))!.status).toBe('DRAFT');
  });

  it('answers 400 for an unknown action or a body that is not an action', async () => {
    const access = testAccess();
    const view = await page(access);

    for (const body of [{ action: 'delete' }, {}, { action: 7 }]) {
      const response = await act(access, view.id, body);
      expect(response.status).toBe(400);
      expect((await answer(response)).details).toBeInstanceOf(Array);
    }
    expect((await stored(access, view.id))!.status).toBe('DRAFT');
  });

  it('answers 404 and reports no change when the page is gone by the time of the write', async () => {
    const access = testAccess();
    const view = await page(access);
    let changed = 0;
    access.storage.cmsView.updateMany = async () => ({ count: 0 });

    const response = await act(access, view.id, { action: 'publish' }, { contentChanged: () => { changed += 1; } });

    expect(response.status).toBe(404);
    expect(changed).toBe(0);
  });

  it('answers 500 with a reference when storage fails', async () => {
    const access = testAccess();
    const view = await page(access);
    access.storage.cmsView.updateMany = async () => { throw new Error('down'); };

    const response = await act(access, view.id, { action: 'archive' });

    expect(response.status).toBe(500);
    expect((await answer(response)).code).toBe('CMS_VIEW_ACTION');
  });
});
