// Saving a section's transitions (how it comes in and goes out while a
// visitor scrolls) through the page update handler.

import { describe, expect, it } from 'vitest';
import '../templates/presets';
import { CMS_ERRORS } from '../errors';
import { SECTION_TRANSITIONS_IN, SECTION_TRANSITIONS_OUT } from '../templates/section-transitions/words';
import type { CmsAccess } from './host';
import { testAccess, testHost } from './test-host';
import { updateView } from './view-update';

interface Slot { id: string; slotName: string; component: string; dataSource: { config: Record<string, unknown> } | null; content: unknown }
interface Page { id: string; slots: Slot[] }

const patch = (access: CmsAccess, id: string, body: unknown) =>
  updateView(testHost(access))(new Request(`https://example.test/api/cms/views/${id}`, { method: 'PATCH', body: JSON.stringify(body) }), { id });

const answer = async (response: Response) => (await response.json()) as Record<string, any>;

async function page(access: CmsAccess) {
  return access.storage.cmsView.create<Page>({
    data: {
      title: 'About', route: '/about', template: 'default', status: 'DRAFT', organizationId: access.organizationId,
      slots: { create: [
        { slotName: 'navigation', component: 'navigation', sortOrder: 0 },
        { slotName: 'intro', component: 'text-cta', sortOrder: 1 },
        { slotName: 'questions', component: 'faq-accordion', sortOrder: 2 },
        { slotName: 'footer', component: 'footer', sortOrder: 3 },
      ] },
    },
    include: { slots: { orderBy: { sortOrder: 'asc' } } },
  });
}

const stored = async (access: CmsAccess, id: string) =>
  (await access.storage.cmsView.findFirst<Page>({ where: { id }, include: { slots: { orderBy: { sortOrder: 'asc' } } } }))!;

describe('updateView — section transitions', () => {
  it('saves both settings next to the section\'s other fields', async () => {
    const access = testAccess();
    const view = await page(access);

    const response = await patch(access, view.id, { slotId: view.slots[1].id, data: { heading: 'Hi', transitionIn: 'pull', transitionOut: 'sink-tilt-left' } });

    expect(response.status).toBe(200);
    expect((await stored(access, view.id)).slots[1].dataSource!.config).toEqual({ heading: 'Hi', transitionIn: 'pull', transitionOut: 'sink-tilt-left' });
  });

  it('accepts every word on the list, and an empty or missing pick', async () => {
    const access = testAccess();
    const view = await page(access);
    for (const transitionIn of [...SECTION_TRANSITIONS_IN, '']) {
      expect((await patch(access, view.id, { slotId: view.slots[1].id, data: { transitionIn } })).status, transitionIn).toBe(200);
    }
    for (const transitionOut of [...SECTION_TRANSITIONS_OUT, '', null]) {
      expect((await patch(access, view.id, { slotId: view.slots[1].id, data: { transitionOut } })).status, String(transitionOut)).toBe(200);
    }
  });

  it('refuses an unknown word with 400 and CMS_279, names the field and the words allowed, and saves nothing', async () => {
    const access = testAccess();
    const view = await page(access);
    await patch(access, view.id, { slotId: view.slots[1].id, data: { heading: 'Before' } });

    const response = await patch(access, view.id, { slotId: view.slots[1].id, data: { heading: 'After', transitionIn: 'spin' } });
    const body = await answer(response);

    expect(response.status).toBe(400);
    expect(body).toEqual({
      error: expect.stringContaining('"transitionIn"'),
      code: 'CMS_279',
      ref: expect.stringMatching(/^CMS_279-/),
      field: 'transitionIn',
      allowed: [...SECTION_TRANSITIONS_IN],
    });
    expect(body.error).toContain('tilt-right');
    expect((await stored(access, view.id)).slots[1].dataSource!.config).toEqual({ heading: 'Before' });
    expect(CMS_ERRORS.CMS_279.file).toBe('packages/ordinatio-cms/src/api/view-update.ts');
  });

  it('refuses a word of the other setting, and a value that is not text', async () => {
    const access = testAccess();
    const view = await page(access);
    for (const data of [{ transitionOut: 'pull' }, { transitionIn: 'up' }, { transitionIn: 3 }, { transitionOut: ['up'] }, { transitionIn: { a: 1 } }, { transitionIn: 'Pull' }]) {
      const response = await patch(access, view.id, { slotId: view.slots[1].id, data });
      expect(response.status, JSON.stringify(data)).toBe(400);
      expect((await answer(response)).code).toBe('CMS_279');
    }
  });

  it('checks the section\'s per-page words the same way', async () => {
    const access = testAccess();
    const view = await page(access);

    const refused = await patch(access, view.id, { slotId: view.slots[1].id, content: { heading: 'Hi', transitionOut: 'fly' } });
    expect(refused.status).toBe(400);
    expect((await answer(refused)).field).toBe('transitionOut');

    const saved = await patch(access, view.id, { slotId: view.slots[1].id, content: { heading: 'Hi', transitionOut: 'up-peel' } });
    expect(saved.status).toBe(200);
    expect((await stored(access, view.id)).slots[1].content).toEqual({ heading: 'Hi', transitionOut: 'up-peel' });
  });

  it('lets questions and answers take only the plain moves', async () => {
    const access = testAccess();
    const view = await page(access);
    const faq = view.slots[2].id;

    expect((await patch(access, view.id, { slotId: faq, data: { transitionIn: 'over', transitionOut: 'up' } })).status).toBe(200);
    expect((await patch(access, view.id, { slotId: faq, data: { transitionOut: 'stay' } })).status).toBe(200);

    const lively = await patch(access, view.id, { slotId: faq, data: { transitionOut: 'up-melt' } });
    expect(lively.status).toBe(400);
    expect(await answer(lively)).toMatchObject({ code: 'CMS_279', field: 'transitionOut', allowed: ['stay', 'up'] });
    expect((await answer(await patch(access, view.id, { slotId: faq, data: { transitionIn: 'porthole' } }))).allowed).toEqual(['over']);
  });

  it('lets the top bar and the bottom bar take none', async () => {
    const access = testAccess();
    const view = await page(access);
    for (const bar of [view.slots[0], view.slots[3]]) {
      const response = await patch(access, view.id, { slotId: bar.id, data: { siteName: 'Acme', transitionIn: 'over' } });
      const body = await answer(response);
      expect(response.status).toBe(400);
      expect(body).toMatchObject({ code: 'CMS_279', allowed: [] });
      expect(body.error).toContain('takes no transitions');
      // Its other fields still save without the pick.
      expect((await patch(access, view.id, { slotId: bar.id, data: { siteName: 'Acme' } })).status).toBe(200);
    }
  });
});
