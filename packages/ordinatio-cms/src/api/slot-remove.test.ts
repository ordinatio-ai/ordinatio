import { describe, expect, it } from 'vitest';
import type { CmsAccess, CmsContentChange } from './host';
import { removeSection } from './slot-remove';
import { REQUIRED_TEMPLATE, answer, page, requestTo, stored } from './slot-test-support';
import { testAccess, testHost, testLogger } from './test-host';

const remove = (access: CmsAccess, id: string, body: unknown, extra = {}) =>
  removeSection(testHost(access, extra))(requestTo('DELETE', id, body), { id });
const names = async (access: CmsAccess, id: string) => (await stored(access, id))!.slots.map(slot => slot.slotName);

describe('removeSection', () => {
  it('removes the section, answers with the page without it, and tells the host which address changed', async () => {
    const access = testAccess();
    const view = await page(access, [['a', 'text-cta'], ['b', 'text-cta']], { route: '/spoke' });
    const seen: CmsContentChange[] = [];

    const response = await remove(access, view.id, { slotId: view.slots[0].id }, { contentChanged: (_: unknown, change: CmsContentChange) => { seen.push(change); } });

    expect(response.status).toBe(200);
    expect((await answer(response)).slots.map((slot: { slotName: string }) => slot.slotName)).toEqual(['b']);
    expect(seen).toEqual([{ scope: 'page', route: '/spoke' }]);
  });

  it('answers 404 with one code, and removes nothing, for a section that is missing, on another page, or another site\'s', async () => {
    const access = testAccess('site-a');
    const view = await page(access, [['a', 'text-cta']]);
    const other = await page(access, [['x', 'text-cta']], { route: '/other' });
    const theirs = await page(access, [['y', 'text-cta']], { route: '/theirs', organizationId: 'site-b' });

    const responses = [
      await remove(access, view.id, { slotId: 'nope' }),
      await remove(access, view.id, { slotId: other.slots[0].id }),
      await remove(access, view.id, { slotId: theirs.slots[0].id }),
      await remove(access, theirs.id, { slotId: theirs.slots[0].id }),
      await remove(access, 'nope', { slotId: view.slots[0].id }),
    ];

    for (const response of responses) {
      expect(response.status).toBe(404);
      expect((await answer(response)).code).toBe('CMS_VIEW_SLOT_NOT_FOUND');
    }
    expect([await names(access, view.id), await names(access, other.id), await names(access, theirs.id)]).toEqual([['a'], ['x'], ['y']]);
  });

  it('answers 404 and removes nothing for a request with no page named', async () => {
    const access = testAccess();
    const view = await page(access, [['a', 'text-cta']]);

    const response = await removeSection(testHost(access))(requestTo('DELETE', '', { slotId: view.slots[0].id }));

    expect((await answer(response)).code).toBe('CMS_VIEW_NOT_FOUND');
    expect(await names(access, view.id)).toEqual(['a']);
  });

  it('answers 400 for a missing or empty slotId, or a body that is not JSON', async () => {
    const access = testAccess();
    const view = await page(access, [['a', 'text-cta']]);

    for (const body of [{}, { slotId: '' }, 'not json']) expect((await remove(access, view.id, body)).status).toBe(400);
    expect(await names(access, view.id)).toEqual(['a']);
  });

  it('refuses the master page and any locked page with 409 before reading the body, removing nothing', async () => {
    const access = testAccess();
    const master = await page(access, [['a', 'text-cta']], { route: '/_guide' });
    const locked = await page(access, [['a', 'text-cta']], { route: '/locked', isLocked: true });

    for (const view of [master, locked]) {
      const response = await remove(access, view.id, 'not json');
      expect(response.status).toBe(409);
      expect((await answer(response)).code).toBe('CMS_259');
      expect(await names(access, view.id)).toEqual(['a']);
    }
  });

  it('refuses removing a required section from a conforming page, allows removing an optional one, and leaves a page that never conformed free', async () => {
    const access = testAccess();
    const view = await page(access, [['hero', 'hero-feature'], ['pad', 'text-blocks'], ['faq', 'faq-feature']], { template: REQUIRED_TEMPLATE });
    const [hero, pad] = view.slots;
    const loose = await page(access, [['faq', 'faq-feature'], ['hero', 'hero-feature']], { route: '/loose', template: REQUIRED_TEMPLATE });

    const refused = await remove(access, view.id, { slotId: hero.id });
    const allowed = await remove(access, view.id, { slotId: pad.id });
    const free = await remove(access, loose.id, { slotId: loose.slots[0].id });

    expect(refused.status).toBe(409);
    const body = await answer(refused);
    expect(body.code).toBe('CMS_346');
    expect(body.violations).toBeInstanceOf(Array);
    expect([allowed.status, free.status]).toEqual([200, 200]);
    expect(await names(access, view.id)).toEqual(['hero', 'faq']);
  });

  it('names the site in the delete and the page touch, inside one transaction', async () => {
    const access = testAccess('site-a');
    const view = await page(access, [['a', 'text-cta']]);
    const real = access.storage.$transaction.bind(access.storage);
    const seen: Array<{ table: string; where: Record<string, unknown> }> = [];
    const outside: string[] = [];
    access.storage.cmsViewSlot.deleteMany = async () => { outside.push('delete'); return { count: 0 }; };
    access.storage.$transaction = run => real(tx => run({
      ...tx,
      cmsViewSlot: { ...tx.cmsViewSlot, deleteMany: (args: any) => { seen.push({ table: 'cmsViewSlot', where: args.where }); return tx.cmsViewSlot.deleteMany(args); } },
      cmsView: { ...tx.cmsView, updateMany: (args: any) => { seen.push({ table: 'cmsView', where: args.where }); return tx.cmsView.updateMany(args); } },
    }));

    const response = await remove(access, view.id, { slotId: view.slots[0].id });

    expect(response.status).toBe(200);
    expect(outside).toEqual([]);
    expect(seen).toEqual([
      { table: 'cmsViewSlot', where: { id: view.slots[0].id, viewId: view.id, view: { organizationId: 'site-a' } } },
      { table: 'cmsView', where: { id: view.id, organizationId: 'site-a' } },
    ]);
  });

  it('answers 500 with a reference when storage fails', async () => {
    const access = testAccess();
    const view = await page(access, [['a', 'text-cta']]);
    access.storage.$transaction = async () => { throw new Error('down'); };
    const log = testLogger();

    const response = await remove(access, view.id, { slotId: view.slots[0].id }, { log });

    expect(response.status).toBe(500);
    expect((await answer(response)).code).toBe('CMS_258');
    expect(log.errors).toHaveLength(1);
  });
});
