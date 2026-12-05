// One site must never read or change another site's pages, whichever storage
// holds them. This runs the editing handlers against a real Postgres database
// with two sites in it. Runs only when asked for:
//   CMS_POSTGRES_DB_TEST=1 pnpm vitest run src/api/site-isolation.db.test.ts

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import '../templates/presets';
import { createTestDatabase, POSTGRES_TESTS_ENABLED, type TestDatabase } from '../storage/postgres-test-db';
import { createCmsApi } from './index';
import type { CmsAccess } from './host';

describe.skipIf(!POSTGRES_TESTS_ENABLED)('site isolation on a real Postgres database', () => {
  let database: TestDatabase;
  let cmsA: ReturnType<typeof createCmsApi>;
  let cmsB: ReturnType<typeof createCmsApi>;

  const as = (organizationId: string): CmsAccess => ({ userId: `editor-${organizationId}`, organizationId, storage: database.storage });
  const send = (handler: (request: Request, params?: { id: string }) => Promise<Response>, method: string, body?: unknown, id?: string) =>
    handler(new Request('https://example.test/api', { method, body: body === undefined ? undefined : JSON.stringify(body) }), id ? { id } : undefined);

  beforeAll(async () => {
    database = await createTestDatabase();
    cmsA = createCmsApi({ authorize: async () => as('site-a') });
    cmsB = createCmsApi({ authorize: async () => as('site-b') });
  });
  afterAll(async () => {
    await database?.drop();
  });

  it("keeps site A's page out of site B's list, reads, edits, publishing and section changes", async () => {
    const created = await send(cmsA.views.create, 'POST', { title: 'Private', route: '/private', template: 'default' });
    expect(created.status, await created.clone().text()).toBe(201);
    const page = (await created.json()) as { id: string; slots: Array<{ id: string }> };
    const sectionId = page.slots[0].id;

    const listedByB = await send(cmsB.views.list, 'GET');
    expect(listedByB.status).toBe(200);
    expect(JSON.stringify(await listedByB.json())).not.toContain('Private');
    expect((await send(cmsB.views.get, 'GET', undefined, page.id)).status).toBe(404);
    expect((await send(cmsB.views.update, 'PATCH', { slotId: sectionId, data: { heading: 'Stolen' } }, page.id)).status).toBe(404);
    expect((await send(cmsB.views.setStatus, 'POST', { action: 'publish' }, page.id)).status).toBe(404);
    expect((await send(cmsB.views.addSection, 'POST', { slotName: 'x', component: 'text-cta' }, page.id)).status).toBe(404);
    expect((await send(cmsB.views.removeSection, 'DELETE', { slotId: sectionId }, page.id)).status).toBe(404);

    const stillThere = (await (await send(cmsA.views.get, 'GET', undefined, page.id)).json()) as { status: string; slots: Array<{ id: string }> };
    expect(stillThere.status).toBe('DRAFT');
    expect(stillThere.slots.map(slot => slot.id)).toContain(sectionId);
  });

  it('lets two sites each have the same address', async () => {
    const a = await send(cmsA.views.create, 'POST', { title: 'Home', route: '/', template: 'default' });
    const b = await send(cmsB.views.create, 'POST', { title: 'Home', route: '/', template: 'default' });
    const again = await send(cmsA.views.create, 'POST', { title: 'Home', route: '/', template: 'default' });

    expect([a.status, b.status, again.status]).toEqual([201, 201, 409]);
  });
});
