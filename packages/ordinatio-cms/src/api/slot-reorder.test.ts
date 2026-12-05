import { describe, expect, it } from 'vitest';
import type { CmsAccess, CmsContentChange } from './host';
import { reorderSections } from './slot-reorder';
import { REQUIRED_TEMPLATE, answer, page, requestTo, stored } from './slot-test-support';
import { testAccess, testHost, testLogger } from './test-host';

const reorder = (access: CmsAccess, id: string, body: unknown, extra = {}) =>
  reorderSections(testHost(access, extra))(requestTo('PATCH', id, body), { id });
const order = (...entries: Array<[string, number]>) => ({ order: entries.map(([slotId, sortOrder]) => ({ slotId, sortOrder })) });
const names = async (access: CmsAccess, id: string) => (await stored(access, id))!.slots.map(slot => slot.slotName);

describe('reorderSections', () => {
  it('gives the sections their new positions, answers with the page in that order, and tells the host which address changed', async () => {
    const access = testAccess();
    const view = await page(access, [['a', 'text-cta'], ['b', 'text-cta'], ['c', 'text-cta']], { route: '/spoke' });
    const [a, b, c] = view.slots;
    const seen: CmsContentChange[] = [];

    const response = await reorder(access, view.id, order([a.id, 2], [b.id, 0], [c.id, 1]), { contentChanged: (_: unknown, change: CmsContentChange) => { seen.push(change); } });
    const body = await answer(response);

    expect(response.status).toBe(200);
    expect(body.slots.map((slot: { slotName: string }) => slot.slotName)).toEqual(['b', 'c', 'a']);
    expect(seen).toEqual([{ scope: 'page', route: '/spoke' }]);
  });

  it('writes nothing when one section is not on the page, and says which', async () => {
    const access = testAccess();
    const view = await page(access, [['a', 'text-cta'], ['b', 'text-cta']]);
    const other = await page(access, [['x', 'text-cta']], { route: '/other' });

    const response = await reorder(access, view.id, order([view.slots[0].id, 5], [other.slots[0].id, 6]));

    expect(response.status).toBe(404);
    expect((await answer(response)).code).toBe('CMS_VIEW_SLOT_NOT_FOUND');
    expect((await stored(access, view.id))!.slots.map(slot => slot.sortOrder)).toEqual([0, 1]);
    expect((await stored(access, other.id))!.slots[0].sortOrder).toBe(0);
  });

  it('answers 400 for an empty or oversized order, a section named twice, a bad position, or a body that is not JSON', async () => {
    const access = testAccess();
    const view = await page(access, [['a', 'text-cta']]);
    const id = view.slots[0].id;
    const tooMany = { order: Array.from({ length: 51 }, (_, index) => ({ slotId: `s${index}`, sortOrder: index })) };

    for (const body of [{ order: [] }, tooMany, order([id, 1], [id, 2]), order([id, -1]), order([id, 1.5]), 'not json']) {
      expect((await reorder(access, view.id, body)).status).toBe(400);
    }
    expect(await names(access, view.id)).toEqual(['a']);
  });

  it('refuses the master page and any locked page with 409 before reading the body', async () => {
    const access = testAccess();
    const master = await page(access, [['a', 'text-cta']], { route: '/_guide' });
    const locked = await page(access, [['a', 'text-cta']], { route: '/locked', isLocked: true });

    for (const view of [master, locked]) {
      const response = await reorder(access, view.id, 'not json');
      expect(response.status).toBe(409);
      expect((await answer(response)).code).toBe('CMS_259');
    }
  });

  it('answers 404 for another site\'s page, an unknown page and no page, changing nothing', async () => {
    const access = testAccess('site-a');
    const theirs = await page(access, [['a', 'text-cta']], { route: '/theirs', organizationId: 'site-b' });
    const mine = await page(access, [['m', 'text-cta']], { route: '/mine' });

    const responses = [
      await reorder(access, theirs.id, order([theirs.slots[0].id, 9])),
      await reorder(access, 'nope', order(['x', 1])),
      await reorderSections(testHost(access))(requestTo('PATCH', '', order([mine.slots[0].id, 9]))),
    ];

    for (const response of responses) expect((await answer(response)).code).toBe('CMS_VIEW_NOT_FOUND');
    expect((await stored(access, theirs.id))!.slots[0].sortOrder).toBe(0);
    expect((await stored(access, mine.id))!.slots[0].sortOrder).toBe(0);
  });

  it('refuses an order that puts a required section out of place, and allows one that keeps them in order', async () => {
    const access = testAccess();
    const view = await page(access, [['hero', 'hero-feature'], ['pad', 'text-blocks'], ['faq', 'faq-feature']], { template: REQUIRED_TEMPLATE });
    const [hero, pad, faq] = view.slots;

    const refused = await reorder(access, view.id, order([faq.id, 0], [hero.id, 2]));
    const kept = await reorder(access, view.id, order([pad.id, 5]));

    expect(refused.status).toBe(409);
    const body = await answer(refused);
    expect(body.code).toBe('CMS_346');
    expect(body.violations).toBeInstanceOf(Array);
    expect(kept.status).toBe(200);
    expect(await names(access, view.id)).toEqual(['hero', 'faq', 'pad']);
  });

  it('leaves a page that never conformed to its template free to be reordered', async () => {
    const access = testAccess();
    const view = await page(access, [['faq', 'faq-feature'], ['hero', 'hero-feature']], { template: REQUIRED_TEMPLATE });
    const [faq, hero] = view.slots;

    expect((await reorder(access, view.id, order([faq.id, 1], [hero.id, 0]))).status).toBe(200);
  });

  it('names the site in each write and runs them with the page touch in one transaction', async () => {
    const access = testAccess('site-a');
    const view = await page(access, [['a', 'text-cta'], ['b', 'text-cta']]);
    const real = access.storage.$transaction.bind(access.storage);
    const filters: Array<{ table: string; where: Record<string, unknown> }> = [];
    const outside: string[] = [];
    for (const table of ['cmsView', 'cmsViewSlot'] as const) {
      const original = access.storage[table].updateMany;
      access.storage[table].updateMany = args => { outside.push(table); return original(args); };
    }
    access.storage.$transaction = run => real(tx => run({
      ...tx,
      cmsView: { ...tx.cmsView, updateMany: (args: any) => { filters.push({ table: 'cmsView', where: args.where }); return tx.cmsView.updateMany(args); } },
      cmsViewSlot: { ...tx.cmsViewSlot, updateMany: (args: any) => { filters.push({ table: 'cmsViewSlot', where: args.where }); return tx.cmsViewSlot.updateMany(args); } },
    }));

    await reorder(access, view.id, order([view.slots[0].id, 1], [view.slots[1].id, 0]));

    expect(outside).toEqual([]);
    expect(filters.map(entry => entry.table)).toEqual(['cmsViewSlot', 'cmsViewSlot', 'cmsView']);
    expect(filters[0].where).toMatchObject({ viewId: view.id, view: { organizationId: 'site-a' } });
    expect(filters[2].where).toEqual({ id: view.id, organizationId: 'site-a' });
  });

  it('answers 500 with a reference when storage fails', async () => {
    const access = testAccess();
    const view = await page(access, [['a', 'text-cta']]);
    access.storage.$transaction = async () => { throw new Error('down'); };
    const log = testLogger();

    const response = await reorder(access, view.id, order([view.slots[0].id, 1]), { log });

    expect(response.status).toBe(500);
    expect((await answer(response)).code).toBe('CMS_257');
    expect(log.errors).toHaveLength(1);
  });
});
