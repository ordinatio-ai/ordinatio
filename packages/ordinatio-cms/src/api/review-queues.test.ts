import { describe, expect, it } from 'vitest';
import { QUEUE_PAGE_SIZE, listReviewQueues, readReviewQueues, type ReviewQueues } from './review-queues';
import { get, testAccess, testHost, testLogger } from './test-host';
import type { CmsAccess } from './host';

interface Item { id: string; title: string; status: string; organizationId: string; _count?: { dependencies: number } }

const day = (n: number) => new Date(Date.UTC(2026, 0, n));

async function seed(access: CmsAccess, organizationId: string, items: Array<{ title: string; status: string; updatedAt: Date }>): Promise<string[]> {
  const schemaType = await access.storage.cmsSchemaType.create<{ id: string }>({
    data: { slug: `article-${organizationId}-${items[0]?.title ?? 'none'}`.toLowerCase().replace(/\s+/g, '-'), label: 'Article', kind: 'content', fields: [], isActive: true, organizationId },
  });
  const ids: string[] = [];
  for (const item of items) {
    const row = await access.storage.cmsArtifact.create<{ id: string }>({
      data: { schemaTypeId: schemaType.id, contentType: 'ARTICLE', slug: `${organizationId}-${item.title}`.toLowerCase().replace(/\s+/g, '-'), authorId: 'author-1', organizationId, ...item },
    });
    ids.push(row.id);
  }
  return ids;
}

const queues = async (access: CmsAccess) =>
  (await (await listReviewQueues(testHost(access))(get())).json()) as ReviewQueues<Item, Item>;

describe('listReviewQueues', () => {
  it('answers empty queues and zero totals for a site with nothing waiting', async () => {
    const response = await listReviewQueues(testHost())(get());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      proposed: [], stale: [], proposedTotal: 0, staleTotal: 0, totalPending: 0, hasMoreProposed: false, hasMoreStale: false,
    });
    expect(QUEUE_PAGE_SIZE).toBe(50);
  });

  it('splits proposed from out-of-date content, newest change first, and leaves everything else out', async () => {
    const access = testAccess('site-a');
    await seed(access, 'site-a', [
      { title: 'Proposed old', status: 'PROPOSED', updatedAt: day(1) },
      { title: 'Proposed new', status: 'PROPOSED', updatedAt: day(3) },
      { title: 'Stale old', status: 'STALE', updatedAt: day(2) },
      { title: 'Stale new', status: 'STALE', updatedAt: day(4) },
      { title: 'Published', status: 'VERIFIED', updatedAt: day(5) },
      { title: 'Draft', status: 'DRAFT', updatedAt: day(6) },
      { title: 'Retired', status: 'DEPRECATED', updatedAt: day(7) },
    ]);

    const body = await queues(access);

    expect(body.proposed.map(item => item.title)).toEqual(['Proposed new', 'Proposed old']);
    expect(body.stale.map(item => item.title)).toEqual(['Stale new', 'Stale old']);
    expect(body).toMatchObject({ proposedTotal: 2, staleTotal: 2, totalPending: 4, hasMoreProposed: false, hasMoreStale: false });
  });

  it('never shows or counts another site\'s content', async () => {
    const access = testAccess('site-a');
    await seed(access, 'site-a', [{ title: 'Mine', status: 'PROPOSED', updatedAt: day(1) }]);
    await seed(access, 'site-b', [
      { title: 'Theirs proposed', status: 'PROPOSED', updatedAt: day(2) },
      { title: 'Theirs stale', status: 'STALE', updatedAt: day(3) },
    ]);

    const mine = await queues(access);
    const theirs = await queues({ ...access, organizationId: 'site-b' });

    expect(mine.proposed.map(item => item.title)).toEqual(['Mine']);
    expect(mine).toMatchObject({ stale: [], proposedTotal: 1, staleTotal: 0, totalPending: 1 });
    expect(theirs).toMatchObject({ proposedTotal: 1, staleTotal: 1, totalPending: 2 });
  });

  it('tells each out-of-date piece how many of its facts are out of date, and only those', async () => {
    const access = testAccess('site-a');
    const [twoStale, noneStale] = await seed(access, 'site-a', [
      { title: 'Two stale facts', status: 'STALE', updatedAt: day(2) },
      { title: 'No stale facts', status: 'STALE', updatedAt: day(1) },
    ]);
    const dependency = (artifactId: string, targetEntityId: string, isStale: boolean) =>
      ({ artifactId, targetEntityType: 'fabric', targetEntityId, targetFieldKey: 'price', isStale });
    await access.storage.cmsDependency.createMany({
      data: [dependency(twoStale, 'f-1', true), dependency(twoStale, 'f-2', true), dependency(twoStale, 'f-3', false), dependency(noneStale, 'f-4', false)],
    });

    const body = await queues(access);

    expect(body.stale.map(item => [item.title, item._count?.dependencies])).toEqual([['Two stale facts', 2], ['No stale facts', 0]]);
    expect(body.proposed).toEqual([]);
    expect(body.staleTotal).toBe(2);
  });

  it('caps each list at the page size while the totals keep counting', async () => {
    const access = testAccess('site-a');
    const many = (status: string, count: number) =>
      Array.from({ length: count }, (_, index) => ({ title: `${status} ${index}`, status, updatedAt: day(index + 1) }));
    await seed(access, 'site-a', [...many('PROPOSED', QUEUE_PAGE_SIZE + 1), ...many('STALE', QUEUE_PAGE_SIZE + 2)]);

    const body = await queues(access);

    expect([body.proposed.length, body.stale.length]).toEqual([QUEUE_PAGE_SIZE, QUEUE_PAGE_SIZE]);
    expect(body).toMatchObject({ proposedTotal: 51, staleTotal: 52, totalPending: 103, hasMoreProposed: true, hasMoreStale: true });
    expect(body.proposed[0].title).toBe('PROPOSED 50');
    expect(body.stale[0].title).toBe('STALE 51');
    expect(body.proposed.map(item => item.title)).not.toContain('PROPOSED 0');
    expect(body.stale.map(item => item.title)).not.toContain('STALE 1');
  });

  it('says which queue has more than it shows, each on its own', async () => {
    const many = (status: string, count: number) =>
      Array.from({ length: count }, (_, index) => ({ title: `${status} ${index}`, status, updatedAt: day(index + 1) }));
    const proposedOver = testAccess('site-a');
    await seed(proposedOver, 'site-a', [...many('PROPOSED', QUEUE_PAGE_SIZE + 1), ...many('STALE', 1)]);
    const staleOver = testAccess('site-a');
    await seed(staleOver, 'site-a', [...many('PROPOSED', 1), ...many('STALE', QUEUE_PAGE_SIZE + 1)]);

    expect(await queues(proposedOver)).toMatchObject({ hasMoreProposed: true, hasMoreStale: false, proposedTotal: 51, staleTotal: 1 });
    expect(await queues(staleOver)).toMatchObject({ hasMoreProposed: false, hasMoreStale: true, proposedTotal: 1, staleTotal: 51 });
    expect((await queues(staleOver)).totalPending).toBe(52);
  });

  it('gives a page the same answer as the API, is switched off with the CMS, and fails under CMS_252', async () => {
    const access = testAccess('site-a');
    await seed(access, 'site-a', [{ title: 'Waiting', status: 'PROPOSED', updatedAt: day(1) }]);
    const log = testLogger();
    const broken = { ...access, storage: { ...access.storage, cmsArtifact: { ...access.storage.cmsArtifact, count: () => Promise.reject(new Error('disk gone')) } } };

    const direct = await readReviewQueues<Item, Item>(access.storage, 'site-a');
    const off = await listReviewQueues(testHost(access, { isEnabled: () => false }))(get());
    const failed = await listReviewQueues(testHost(broken, { log }))(get('/api/cms/reviews'));
    const body = (await failed.json()) as { error: string; code: string; ref: string };

    expect(JSON.parse(JSON.stringify(direct))).toEqual(await queues(access));
    expect(off.status).toBe(503);
    expect(failed.status).toBe(500);
    expect(body).toMatchObject({ error: 'Failed to list reviews', code: 'CMS_252' });
    expect(log.errors[0].context).toMatchObject({ route: 'GET /api/cms/reviews', code: 'CMS_252', ref: body.ref, error: 'disk gone' });
  });
});
