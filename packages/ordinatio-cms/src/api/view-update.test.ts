import { describe, expect, it, vi } from 'vitest';
import { PAGE_CUSTOM_CSS_MAX_LENGTH } from '../templates/sanitize-page-css';
import type { CmsAccess, CmsContentChange, CmsFeature } from './host';
import { testAccess, testHost, testLogger } from './test-host';
import { updateView } from './view-update';

interface Page { id: string; route: string; customCss: string | null; updatedAt: Date; slots: Slot[] }
interface Slot { id: string; slotName: string; component: string; presetId: string | null; dataSource: unknown; content: unknown }

const patch = (access: CmsAccess, id: string, body: unknown, extra = {}) =>
  updateView(testHost(access, extra))(
    new Request(`https://example.test/api/cms/views/${id}`, { method: 'PATCH', body: typeof body === 'string' ? body : JSON.stringify(body) }),
    { id },
  );

const answer = async (response: Response) => (await response.json()) as Record<string, any>;

async function page(access: CmsAccess, overrides: Record<string, unknown> = {}) {
  return access.storage.cmsView.create<{ id: string; slots: Array<{ id: string }> }>({
    data: {
      title: 'About', route: '/about', template: 'basic', status: 'DRAFT', organizationId: access.organizationId,
      slots: { create: [{ slotName: 'hero', component: 'hero', sortOrder: 0 }, { slotName: 'footer', component: 'footer', sortOrder: 1 }] },
      ...overrides,
    },
    include: { slots: { orderBy: { sortOrder: 'asc' } } },
  });
}

const variation = (access: CmsAccess, sectionType: string, organizationId = access.organizationId) =>
  access.storage.cmsSectionPreset.create<{ id: string }>({ data: { sectionType, organizationId, name: `${sectionType} look`, props: {}, sortOrder: 0 } });

const off = (...features: CmsFeature[]) => ({ isEnabled: (feature: CmsFeature) => !features.includes(feature) });

describe('updateView — saving a section', () => {
  it('wraps the words as the section\'s static config and answers with the page, sections in order', async () => {
    const access = testAccess();
    const view = await page(access);

    const response = await patch(access, view.id, { slotId: view.slots[0].id, data: { title: 'Hello' } });
    const body = (await answer(response)) as unknown as Page;

    expect(response.status).toBe(200);
    expect(body.slots.map(slot => slot.slotName)).toEqual(['hero', 'footer']);
    expect(body.slots[0].dataSource).toEqual({ type: 'static', config: { title: 'Hello' } });
    expect(body.slots[1].dataSource ?? null).toBeNull();
  });

  it('touches the page\'s update time and tells the host which address changed', async () => {
    const access = testAccess();
    const view = await page(access);
    const before = (await access.storage.cmsView.findFirst<Page>({ where: { id: view.id } }))!.updatedAt;
    const seen: CmsContentChange[] = [];

    await patch(access, view.id, { slotId: view.slots[0].id, data: { a: 1 } }, { contentChanged: (_: unknown, change: CmsContentChange) => { seen.push(change); } });

    const after = (await access.storage.cmsView.findFirst<Page>({ where: { id: view.id } }))!.updatedAt;
    expect(after.getTime()).toBeGreaterThanOrEqual(before.getTime());
    expect(seen).toEqual([{ scope: 'page', route: '/about' }]);
  });

  it('saves a section\'s own words without touching its data', async () => {
    const access = testAccess();
    const view = await page(access);
    await patch(access, view.id, { slotId: view.slots[0].id, data: { keep: 'me' } });

    const response = await patch(access, view.id, { slotId: view.slots[0].id, content: { headline: 'Words' } });
    const hero = ((await answer(response)) as unknown as Page).slots[0];

    expect(hero.content).toEqual({ headline: 'Words' });
    expect(hero.dataSource).toEqual({ type: 'static', config: { keep: 'me' } });
  });

  it('clears the section\'s data with null, and leaves it alone when the field is left out', async () => {
    const access = testAccess();
    const view = await page(access);
    await patch(access, view.id, { slotId: view.slots[0].id, data: { a: 1 } });

    const untouched = await answer(await patch(access, view.id, { slotId: view.slots[0].id, content: { b: 2 } }));
    expect(untouched.slots[0].dataSource).toEqual({ type: 'static', config: { a: 1 } });

    const cleared = await answer(await patch(access, view.id, { slotId: view.slots[0].id, data: null }));
    expect(cleared.slots[0].dataSource ?? null).toBeNull();
  });

  it('answers 404 for a section that is not on this page, or a page that is not this site\'s', async () => {
    const access = testAccess('site-a');
    const mine = await page(access);
    const other = await page(access, { route: '/other' });
    const theirs = await page(access, { route: '/theirs', organizationId: 'site-b' });

    const wrongPage = await patch(access, mine.id, { slotId: other.slots[0].id, data: { a: 1 } });
    const wrongSite = await patch(access, theirs.id, { slotId: theirs.slots[0].id, data: { a: 1 } });
    const unknown = await patch(access, 'nope', { customCss: 'a{}' });

    expect(wrongPage.status).toBe(404);
    expect((await answer(wrongPage)).code).toBe('CMS_VIEW_SLOT_NOT_FOUND');
    expect(wrongSite.status).toBe(404);
    expect(unknown.status).toBe(404);
    expect((await answer(unknown)).code).toBe('CMS_VIEW_NOT_FOUND');
    const untouched = await access.storage.cmsViewSlot.findFirst<Slot>({ where: { id: theirs.slots[0].id } });
    expect(untouched!.dataSource ?? null).toBeNull();
  });
});

describe('updateView — no page named', () => {
  it('answers 404 and writes to no page when the address carries no id', async () => {
    const access = testAccess();
    const view = await page(access);
    const master = await page(access, { route: '/_guide' });

    const response = await updateView(testHost(access))(
      new Request('https://example.test/api/cms/views', { method: 'PATCH', body: JSON.stringify({ customCss: 'a{}' }) }),
    );

    expect(response.status).toBe(404);
    expect((await answer(response)).code).toBe('CMS_VIEW_NOT_FOUND');
    for (const row of [view, master]) {
      expect((await access.storage.cmsView.findFirst<Page>({ where: { id: row.id } }))!.customCss ?? null).toBeNull();
    }
  });
});

describe('updateView — the locked master page', () => {
  it('refuses with 409 for the master route and for any locked page, before reading the body, with every flag on', async () => {
    const access = testAccess();
    const master = await page(access, { route: '/_guide' });
    const locked = await page(access, { route: '/locked', isLocked: true });

    for (const view of [master, locked]) {
      const response = await patch(access, view.id, 'not json at all');
      const body = await answer(response);
      expect(response.status).toBe(409);
      expect(body.code).toBe('CMS_259');
      expect(body.ref).toMatch(/^CMS_259-/);
    }
    const stored = await access.storage.cmsViewSlot.findFirst<Slot>({ where: { id: master.slots[0].id } });
    expect(stored!.dataSource ?? null).toBeNull();
  });

  it('logs the refusal as a notice, not a failure', async () => {
    const access = testAccess();
    const master = await page(access, { route: '/_guide' });
    const log = testLogger();

    await patch(access, master.id, { customCss: 'a{}' }, { log });

    expect(log.errors).toEqual([]);
    expect(log.notes).toHaveLength(1);
    expect(log.notes[0].level).toBe('info');
  });
});

describe('updateView — requests that change nothing', () => {
  it('refuses a section field without a section', async () => {
    const access = testAccess();
    const view = await page(access);

    for (const body of [{ data: { a: 1 } }, { presetId: null }, { content: { a: 1 } }]) {
      const response = await patch(access, view.id, body);
      expect(response.status).toBe(400);
      expect((await answer(response)).code).toBe('CMS_VIEW_EMPTY_UPDATE');
    }
  });

  it('refuses an empty body and a section named with nothing to change', async () => {
    const access = testAccess();
    const view = await page(access);

    for (const body of [{}, { slotId: view.slots[0].id }]) {
      const response = await patch(access, view.id, body);
      const refusal = await answer(response);
      expect(response.status).toBe(400);
      expect(refusal.code).toBe('CMS_VIEW_EMPTY_UPDATE');
      expect(refusal.ref).toMatch(/^CMS_VIEW_EMPTY_UPDATE-/);
    }
  });

  it('answers 400 for a body that fails validation, naming the issues', async () => {
    const access = testAccess();
    const view = await page(access);

    for (const body of [{ slotId: view.slots[0].id, content: null }, { slotId: view.slots[0].id, data: 'text' }, { customCss: 'x'.repeat(PAGE_CUSTOM_CSS_MAX_LENGTH + 1) }]) {
      const response = await patch(access, view.id, body);
      expect(response.status).toBe(400);
      expect((await answer(response)).details).toBeInstanceOf(Array);
    }
  });
});

describe('updateView — the page\'s own CSS', () => {
  it('saves it, with no section named', async () => {
    const access = testAccess();
    const view = await page(access);

    const body = await answer(await patch(access, view.id, { customCss: '.hero { color: red }' }));

    expect(body.customCss).toBe('.hero { color: red }');
  });

  it('saves it together with a section change, even when the section is not changing', async () => {
    const access = testAccess();
    const view = await page(access);

    const response = await patch(access, view.id, { slotId: view.slots[0].id, customCss: 'a{}' });

    expect(response.status).toBe(200);
    expect((await answer(response)).customCss).toBe('a{}');
  });

  it('treats blank as off, and null as off', async () => {
    const access = testAccess();
    const view = await page(access);
    await patch(access, view.id, { customCss: 'a{}' });

    expect((await answer(await patch(access, view.id, { customCss: '   \n ' }))).customCss).toBeNull();
    await patch(access, view.id, { customCss: 'a{}' });
    expect((await answer(await patch(access, view.id, { customCss: null }))).customCss).toBeNull();
  });

  it('answers 400 while CMS_PAGE_CUSTOM_CSS is off, and still saves section changes', async () => {
    const access = testAccess();
    const view = await page(access);

    const refused = await patch(access, view.id, { customCss: 'a{}' }, off('CMS_PAGE_CUSTOM_CSS'));
    const allowed = await patch(access, view.id, { slotId: view.slots[0].id, data: { a: 1 } }, off('CMS_PAGE_CUSTOM_CSS'));

    expect(refused.status).toBe(400);
    expect(await answer(refused)).toMatchObject({ code: 'FEATURE_DISABLED' });
    expect(allowed.status).toBe(200);
    expect((await access.storage.cmsView.findFirst<Page>({ where: { id: view.id } }))!.customCss ?? null).toBeNull();
  });
});

describe('updateView — following a variation', () => {
  it('links a section to a variation of its own type, and unlinks it with null', async () => {
    const access = testAccess();
    const view = await page(access);
    const look = await variation(access, 'hero');

    const linked = await answer(await patch(access, view.id, { slotId: view.slots[0].id, presetId: look.id }));
    expect(linked.slots[0].presetId).toBe(look.id);

    const unlinked = await answer(await patch(access, view.id, { slotId: view.slots[0].id, presetId: null }));
    expect(unlinked.slots[0].presetId).toBeNull();
  });

  it('answers 404, the same for each, to a variation that is missing, another site\'s, or another section\'s', async () => {
    const access = testAccess();
    const view = await page(access);
    const theirs = await variation(access, 'hero', 'site-b');
    const footerLook = await variation(access, 'footer');

    const refusals = await Promise.all(['nope', theirs.id, footerLook.id].map(async presetId => {
      const response = await patch(access, view.id, { slotId: view.slots[0].id, presetId });
      return { status: response.status, code: (await answer(response)).code };
    }));

    expect(refusals).toEqual(Array(3).fill({ status: 404, code: 'CMS_230' }));
    const stored = await access.storage.cmsViewSlot.findFirst<Slot>({ where: { id: view.slots[0].id } });
    expect(stored!.presetId ?? null).toBeNull();
  });

  it('answers 400 to following a variation while CMS_SECTION_VARIATIONS is off, but still lets a section unfollow', async () => {
    const access = testAccess();
    const view = await page(access);
    const look = await variation(access, 'hero');
    await patch(access, view.id, { slotId: view.slots[0].id, presetId: look.id });

    const refused = await patch(access, view.id, { slotId: view.slots[1].id, presetId: look.id }, off('CMS_SECTION_VARIATIONS'));
    const unlinked = await patch(access, view.id, { slotId: view.slots[0].id, presetId: null }, off('CMS_SECTION_VARIATIONS'));

    expect(refused.status).toBe(400);
    expect((await answer(refused)).code).toBe('FEATURE_DISABLED');
    expect(unlinked.status).toBe(200);
  });

  it('refuses new words on a section that follows a variation, unless the request names presetId too', async () => {
    const access = testAccess();
    const view = await page(access);
    const look = await variation(access, 'hero');
    await patch(access, view.id, { slotId: view.slots[0].id, presetId: look.id });

    const refused = await patch(access, view.id, { slotId: view.slots[0].id, data: { title: 'x' } });
    expect(refused.status).toBe(409);
    expect((await answer(refused)).code).toBe('CMS_SLOT_LINKED_WRITE_REFUSED');

    const empty = await patch(access, view.id, { slotId: view.slots[0].id, data: {} });
    const restated = await patch(access, view.id, { slotId: view.slots[0].id, data: { title: 'x' }, presetId: look.id });
    const unlinking = await patch(access, view.id, { slotId: view.slots[0].id, data: { title: 'x' }, presetId: null });
    expect([empty.status, restated.status, unlinking.status]).toEqual([200, 200, 200]);
  });
});

describe('updateView — what the save is made of', () => {
  it('runs both writes inside one transaction, each naming the site in its own filter', async () => {
    const access = testAccess('site-a');
    const view = await page(access);
    const outside: string[] = [];
    const inside: Array<{ table: string; where: Record<string, unknown> }> = [];
    const watch = (table: 'cmsView' | 'cmsViewSlot', tables: Record<string, any>, into: (where: Record<string, unknown>) => void) => ({
      ...tables[table],
      updateMany: (args: { where: Record<string, unknown> }) => { into(args.where); return tables[table].updateMany(args); },
    });
    const real = access.storage;
    const spied = {
      ...real,
      cmsView: watch('cmsView', real as any, () => outside.push('cmsView')),
      cmsViewSlot: watch('cmsViewSlot', real as any, () => outside.push('cmsViewSlot')),
      $transaction: (run: (tx: any) => Promise<unknown>) => real.$transaction(tx => run({
        ...tx,
        cmsView: watch('cmsView', tx as any, where => inside.push({ table: 'cmsView', where })),
        cmsViewSlot: watch('cmsViewSlot', tx as any, where => inside.push({ table: 'cmsViewSlot', where })),
      })),
    } as unknown as CmsAccess['storage'];

    const response = await patch({ ...access, storage: spied }, view.id, { slotId: view.slots[0].id, data: { a: 1 } });

    expect(response.status).toBe(200);
    expect(outside).toEqual([]);
    expect(inside.map(write => write.table)).toEqual(['cmsViewSlot', 'cmsView']);
    expect(inside[0].where).toMatchObject({ view: { organizationId: 'site-a' } });
    expect(inside[1].where).toMatchObject({ organizationId: 'site-a' });
  });

  it('ignores a raw props field, writing nothing to the section\'s props', async () => {
    const access = testAccess();
    const view = await page(access);

    const response = await patch(access, view.id, { slotId: view.slots[0].id, data: { a: 1 }, props: { injected: true } });
    const stored = await access.storage.cmsViewSlot.findFirst<{ props: unknown }>({ where: { id: view.slots[0].id } });

    expect(response.status).toBe(200);
    expect(JSON.stringify(stored!.props ?? null)).not.toContain('injected');
  });

  it('lets a section that follows a variation save its own words, with or without the variations switch', async () => {
    const access = testAccess();
    const view = await page(access);
    const look = await variation(access, 'hero');
    await patch(access, view.id, { slotId: view.slots[0].id, presetId: look.id });

    const withSwitch = await patch(access, view.id, { slotId: view.slots[0].id, content: { headline: 'One' } });
    const without = await patch(access, view.id, { slotId: view.slots[0].id, content: { headline: 'Two' } }, off('CMS_SECTION_VARIATIONS'));

    expect([withSwitch.status, without.status]).toEqual([200, 200]);
    expect(((await answer(without)) as unknown as Page).slots[0].content).toEqual({ headline: 'Two' });
  });
});

describe('updateView — when the save cannot finish', () => {
  it('answers 404 and reports no change when the page or section is gone by the time of the write', async () => {
    const access = testAccess();
    const view = await page(access);
    const changed = vi.fn();
    const rows = access.storage.cmsViewSlot;
    const gone = { ...access, storage: { ...access.storage, $transaction: (run: (tx: unknown) => Promise<unknown>) => run({ ...access.storage, cmsViewSlot: { ...rows, updateMany: async () => ({ count: 0 }) } }) } } as unknown as CmsAccess;

    const response = await patch(gone, view.id, { slotId: view.slots[0].id, data: { a: 1 } }, { contentChanged: changed });

    expect(response.status).toBe(404);
    expect((await answer(response)).code).toBe('CMS_VIEW_SLOT_NOT_FOUND');
    expect(changed).not.toHaveBeenCalled();
  });

  it('answers 500 with a reference when storage fails, without the storage error in the body', async () => {
    const access = testAccess();
    const view = await page(access);
    access.storage.$transaction = async () => { throw new Error('connection string leaked'); };

    const response = await patch(access, view.id, { customCss: 'a{}' });
    const text = JSON.stringify(await answer(response));

    expect(response.status).toBe(500);
    expect(text).toContain('CMS_VIEW_UPDATE');
    expect(text).not.toContain('connection string');
  });
});
