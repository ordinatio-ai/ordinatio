import { describe, expect, it } from 'vitest';
import { getView } from './view-detail';
import { testAccess, testHost } from './test-host';
import type { CmsAccess } from './host';

const read = (access: CmsAccess, id: string, extra = {}) =>
  getView(testHost(access, extra))(new Request(`https://example.test/api/cms/views/${id}`), { id });

function page(access: CmsAccess, organizationId: string, route: string) {
  return access.storage.cmsView.create<{ id: string }>({
    data: {
      title: 'Page', route, template: 'basic', status: 'DRAFT', organizationId,
      slots: { create: [
        { slotName: 'footer', component: 'footer', sortOrder: 1 },
        { slotName: 'hero', component: 'hero', sortOrder: 0 },
      ] },
    },
    include: { slots: { orderBy: { sortOrder: 'asc' } } },
  });
}

describe('getView', () => {
  it('returns the page with its sections in order', async () => {
    const access = testAccess('site-a');
    const view = await page(access, 'site-a', '/about');

    const response = await read(access, view.id);
    const body = (await response.json()) as { id: string; slots: Array<{ slotName: string }> };

    expect(response.status).toBe(200);
    expect(body.id).toBe(view.id);
    expect(body.slots.map(slot => slot.slotName)).toEqual(['hero', 'footer']);
  });

  it('answers 404 with a reference for another site\'s page, an unknown id, or no id', async () => {
    const access = testAccess('site-a');
    const theirs = await page(access, 'site-b', '/theirs');

    for (const id of [theirs.id, 'nope', '']) {
      const response = await read(access, id);
      const body = (await response.json()) as { code: string; ref: string };
      expect(response.status).toBe(404);
      expect(body.code).toBe('CMS_VIEW_NOT_FOUND');
      expect(body.ref).toMatch(/^CMS_VIEW_NOT_FOUND-/);
    }
  });

  it('answers 500 with a reference when storage fails', async () => {
    const access = testAccess('site-a');
    access.storage.cmsView.findFirst = async () => { throw new Error('down'); };

    const response = await read(access, 'x');

    expect(response.status).toBe(500);
    expect(((await response.json()) as { code: string }).code).toBe('CMS_VIEW_GET');
  });
});
