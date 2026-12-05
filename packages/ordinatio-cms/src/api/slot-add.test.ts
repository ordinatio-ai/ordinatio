import { describe, expect, it } from 'vitest';
import { getActiveTheme } from '../themes/active';
import type { CmsAccess, CmsContentChange } from './host';
import { addSection } from './slot-add';
import { REQUIRED_TEMPLATE, answer, page, requestTo, stored } from './slot-test-support';
import { testAccess, testHost, testLogger } from './test-host';
import { activateTheme } from '../themes/activate';
import { exampleBrandTheme } from '../themes/example-brand-theme';

activateTheme(exampleBrandTheme);

const add = (access: CmsAccess, id: string, body: unknown, extra = {}) =>
  addSection(testHost(access, extra))(requestTo('POST', id, body), { id });
const off = (...features: string[]) => ({ isEnabled: (feature: string) => !features.includes(feature) });

describe('addSection', () => {
  it('adds the section with the theme\'s starter content, answers 201 with the page, and tells the host which address changed', async () => {
    const access = testAccess();
    const view = await page(access, [['hero', 'hero-feature']], { route: '/spoke' });
    const seen: CmsContentChange[] = [];

    const response = await add(access, view.id, { slotName: 'closing', component: 'text-cta', sortOrder: 5 }, { contentChanged: (_: unknown, change: CmsContentChange) => { seen.push(change); } });
    const body = await answer(response);

    expect(response.status).toBe(201);
    expect(body.slots.map((slot: { slotName: string }) => slot.slotName)).toEqual(['hero', 'closing']);
    expect(body.slots[1].dataSource).toEqual({ type: 'static', config: getActiveTheme().sectionDefaults['text-cta'] });
    expect(body.slots[1].presetId ?? null).toBeNull();
    expect(seen).toEqual([{ scope: 'page', route: '/spoke' }]);
  });

  it('puts the section last when no position is given', async () => {
    const access = testAccess();
    const view = await page(access, [['hero', 'hero-feature']]);

    const body = await answer(await add(access, view.id, { slotName: 'x', component: 'text-cta' }));

    expect(body.slots.at(-1).sortOrder).toBe(99);
  });

  it('answers 400 for an unknown section, a missing name, or a body that is not JSON', async () => {
    const access = testAccess();
    const view = await page(access, [['hero', 'hero-feature']]);

    for (const body of [{ slotName: 'x', component: 'not-a-section' }, { component: 'text-cta' }, { slotName: 'x', component: 'toString' }, 'not json']) {
      const response = await add(access, view.id, body);
      expect(response.status).toBe(400);
    }
    expect((await stored(access, view.id))!.slots).toHaveLength(1);
  });

  it('refuses the master page and any locked page with 409, even for a body that is not JSON', async () => {
    const access = testAccess();
    const master = await page(access, [], { route: '/_guide' });
    const locked = await page(access, [], { route: '/locked', isLocked: true });

    for (const view of [master, locked]) {
      const response = await add(access, view.id, 'not json');
      expect(response.status).toBe(409);
      expect((await answer(response)).code).toBe('CMS_259');
      expect((await stored(access, view.id))!.slots).toHaveLength(0);
    }
  });

  it('answers 404 for another site\'s page, an unknown page, and no page, adding nothing', async () => {
    const access = testAccess('site-a');
    const theirs = await page(access, [], { route: '/theirs', organizationId: 'site-b' });

    const responses = [
      await add(access, theirs.id, { slotName: 'x', component: 'text-cta' }),
      await add(access, 'nope', { slotName: 'x', component: 'text-cta' }),
      await addSection(testHost(access))(requestTo('POST', '', { slotName: 'x', component: 'text-cta' })),
    ];

    for (const response of responses) expect((await answer(response)).code).toBe('CMS_VIEW_NOT_FOUND');
    expect((await stored(access, theirs.id))!.slots).toHaveLength(0);
  });

  it('starts the section empty and following a variation of its own type, and refuses a variation that is missing, another site\'s, or another section\'s', async () => {
    const access = testAccess('site-a');
    const view = await page(access, [['hero', 'hero-feature']]);
    const preset = (sectionType: string, organizationId = 'site-a') =>
      access.storage.cmsSectionPreset.create<{ id: string }>({ data: { sectionType, organizationId, name: `${sectionType}-${organizationId}`, props: {}, sortOrder: 0 } });
    const mine = await preset('text-cta');
    const theirs = await preset('text-cta', 'site-b');
    const wrongType = await preset('hero-feature');

    const refusals = await Promise.all(['nope', theirs.id, wrongType.id].map(async presetId => {
      const response = await add(access, view.id, { slotName: 'x', component: 'text-cta', presetId });
      return { status: response.status, code: (await answer(response)).code };
    }));
    const linked = await answer(await add(access, view.id, { slotName: 'x', component: 'text-cta', presetId: mine.id }));

    expect(refusals).toEqual(Array(3).fill({ status: 404, code: 'CMS_230' }));
    expect(linked.slots.at(-1)).toMatchObject({ presetId: mine.id, dataSource: { type: 'static', config: {} } });
  });

  it('answers 400 to a variation while CMS_SECTION_VARIATIONS is off, but adds a plain section', async () => {
    const access = testAccess();
    const view = await page(access, []);

    const refused = await add(access, view.id, { slotName: 'x', component: 'text-cta', presetId: 'any' }, off('CMS_SECTION_VARIATIONS'));
    const plain = await add(access, view.id, { slotName: 'y', component: 'text-cta' }, off('CMS_SECTION_VARIATIONS'));

    expect([refused.status, plain.status]).toEqual([400, 201]);
    expect((await answer(refused)).code).toBe('FEATURE_DISABLED');
  });

  it('refuses a second copy that would put a required section out of order, but not one that keeps the order', async () => {
    const access = testAccess();
    const view = await page(access, [['pad', 'text-blocks'], ['hero', 'hero-feature'], ['faq', 'faq-feature']], { template: REQUIRED_TEMPLATE });

    // A second faq placed first becomes the faq the order is judged by, ahead of the hero.
    const refused = await add(access, view.id, { slotName: 'early-faq', component: 'faq-feature', sortOrder: 0 });
    const kept = await add(access, view.id, { slotName: 'late-faq', component: 'faq-feature', sortOrder: 9 });

    expect(refused.status).toBe(409);
    const body = await answer(refused);
    expect(body.code).toBe('CMS_346');
    expect(body.violations).toBeInstanceOf(Array);
    expect(kept.status).toBe(201);
    expect((await stored(access, view.id))!.slots.map(slot => slot.slotName)).toEqual(['pad', 'hero', 'faq', 'late-faq']);
  });

  it('runs the create inside one transaction that confirms the page for the site first', async () => {
    const access = testAccess('site-a');
    const view = await page(access, []);
    const real = access.storage.$transaction.bind(access.storage);
    const order: string[] = [];
    access.storage.$transaction = run => real(tx => run({
      ...tx,
      cmsView: { ...tx.cmsView, findFirst: (args: any) => { order.push(`view:${JSON.stringify(args.where)}`); return tx.cmsView.findFirst(args); } },
      cmsViewSlot: { ...tx.cmsViewSlot, create: (args: any) => { order.push('create'); return tx.cmsViewSlot.create(args); } },
    }));

    await add(access, view.id, { slotName: 'x', component: 'text-cta' });

    expect(order[0]).toBe(`view:${JSON.stringify({ id: view.id, organizationId: 'site-a' })}`);
    expect(order).toContain('create');
    expect(order.indexOf('create')).toBeGreaterThan(0);
  });

  it('answers 404 and creates nothing when the page is gone by the time of the write', async () => {
    const access = testAccess();
    const view = await page(access, []);
    const real = access.storage.$transaction.bind(access.storage);
    access.storage.$transaction = run => real(tx => run({ ...tx, cmsView: { ...tx.cmsView, findFirst: async () => null } }));

    const response = await add(access, view.id, { slotName: 'x', component: 'text-cta' });

    expect(response.status).toBe(404);
    expect((await stored(access, view.id))!.slots).toHaveLength(0);
  });

  it('answers 500 with a reference when storage fails', async () => {
    const access = testAccess();
    const view = await page(access, []);
    access.storage.$transaction = async () => { throw new Error('down'); };
    const log = testLogger();

    const response = await add(access, view.id, { slotName: 'x', component: 'text-cta' }, { log });

    expect(response.status).toBe(500);
    expect((await answer(response)).code).toBe('CMS_256');
    expect(log.errors).toHaveLength(1);
  });
});
