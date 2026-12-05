// What every storage adapter must do when the CMS writes: defaults, the
// uniqueness and not-found failures the engine reacts to, removal of
// dependent rows, and all-or-nothing transactions.

import { CMS_STORAGE_ERROR_CODES } from '../types';
import { uniqueViolationColumns } from '../violations';
import { check, column, datesIn, failureOf, freshScope, same, type StorageBehaviorCase } from './kit';

const { uniqueViolation, recordNotFound } = CMS_STORAGE_ERROR_CODES;

export const WRITE_CASES: StorageBehaviorCase[] = [
  {
    name: 'create fills in defaults and returns the stored row',
    async run(storage) {
      const organizationId = freshScope();
      const view = await storage.cmsView.create({ data: { route: '/defaults', title: 'Defaults', template: 'default', organizationId } });
      check(typeof view.id === 'string' && view.id.length > 0, 'an id is generated');
      same(
        { status: view.status, isLocked: view.isLocked, metadata: view.metadata, publishedAt: view.publishedAt, customCss: view.customCss },
        { status: 'DRAFT', isLocked: false, metadata: null, publishedAt: null, customCss: null },
        'column defaults',
      );
      check(view.createdAt instanceof Date && view.updatedAt instanceof Date, 'timestamps are dates');
      const again = await storage.cmsView.findFirst({ where: { id: view.id, organizationId } });
      same(again, view, 'reading it back gives the same row');
      check(again?.createdAt instanceof Date && again.updatedAt instanceof Date, 'timestamps read back as dates, not text');
    },
  },
  {
    name: 'update changes only what it is given and moves updatedAt forward',
    async run(storage) {
      const organizationId = freshScope();
      const created = await storage.cmsView.create({
        data: { route: '/edit', title: 'Before', template: 'default', organizationId, description: 'Keep me', customCss: '.a{}', isLocked: true },
      });
      await new Promise(resolve => setTimeout(resolve, 5));
      const published = new Date('2026-05-01T09:30:00.000Z');
      const updated = await storage.cmsView.update({
        where: { id: created.id },
        data: { title: 'After', status: 'VERIFIED', publishedAt: published, metadata: { seo: { noindex: true } }, description: undefined },
      });
      check((updated.updatedAt as Date).getTime() > (created.updatedAt as Date).getTime(), 'updatedAt moved forward');
      const expected = { ...created, title: 'After', status: 'VERIFIED', publishedAt: published, metadata: { seo: { noindex: true } }, updatedAt: updated.updatedAt };
      same(updated, expected, 'the given columns changed and every other column is as it was');
      same(await storage.cmsView.findFirst({ where: { id: created.id } }), expected, 'and that is what was stored');

      const untouched = await storage.cmsView.update({ where: { id: created.id }, data: {} });
      same(untouched, expected, 'an update that changes nothing leaves the row as it was, updatedAt included');
    },
  },
  {
    name: 'a duplicate of a unique key is refused with the unique-violation code',
    async run(storage) {
      const organizationId = freshScope();
      const data = { route: '/twice', title: 'Once', template: 'default', organizationId };
      await storage.cmsView.create({ data });
      const duplicate = await failureOf(() => storage.cmsView.create({ data }), 'second view on the same route');
      same(duplicate.code, uniqueViolation, 'create collision');
      const collided = uniqueViolationColumns(duplicate) ?? [];
      check(collided.includes('route') && collided.includes('organizationId'), 'the failure says which columns collided');

      await storage.cmsView.create({ data: { ...data, route: '/other' } });
      const other = await storage.cmsView.findUnique({ where: { route_organizationId: { route: '/other', organizationId } } });
      const renamed = await failureOf(() => storage.cmsView.update({ where: { id: other!.id }, data: { route: '/twice' } }), 'rename onto a taken route');
      same(renamed.code, uniqueViolation, 'update collision');
      same(await storage.cmsView.count({ where: { organizationId } }), 2, 'nothing was added or lost');

      await storage.cmsView.create({ data: { ...data, organizationId: `${organizationId}-b` } });
    },
  },
  {
    name: 'every unique key the engine relies on refuses a duplicate',
    async run(storage) {
      const organizationId = freshScope();
      const article = { title: 'T', slug: 'same-slug', organizationId, tags: [] };
      const artifact = await storage.cmsArtifact.create({ data: article });
      same((await failureOf(() => storage.cmsArtifact.create({ data: article }), 'second article with the slug')).code, uniqueViolation, 'article slug');
      await storage.cmsArtifact.create({ data: { ...article, contentType: 'FAQ' } });

      const version = { artifactId: artifact.id, version: 1 };
      await storage.cmsArtifactVersion.create({ data: version });
      const again = await failureOf(() => storage.cmsArtifactVersion.create({ data: version }), 'second version 1 of an article');
      same(again.code, uniqueViolation, 'article version number');
      check(uniqueViolationColumns(again)?.includes('version'), 'and it names the version column');

      const post = (contentItemId: string, route: string) => {
        const data = { contentItemId, organizationId, siteId: 'site', destinationId: 'blog', route, publicationDate: new Date('2026-04-01T00:00:00Z'), tags: [], content: {} };
        return storage.cmsPublisherPost.upsert({ where: { contentItemId_organizationId: { contentItemId, organizationId } }, create: data, update: data });
      };
      await post('one', '/taken');
      same((await failureOf(() => post('two', '/taken'), 'second post on the route')).code, uniqueViolation, 'published post route');
      await post('two', '/free');
      same((await failureOf(() => post('two', '/taken'), 'moving a post onto a taken route')).code, uniqueViolation, 'published post route, on update');
    },
  },
  {
    name: 'an empty part of a unique key never collides',
    async run(storage) {
      const organizationId = freshScope();
      const artifact = await storage.cmsArtifact.create({ data: { title: 'T', slug: 'nulls', organizationId, tags: [] } });
      const link = { artifactId: artifact.id, targetEntityType: 'fabric', targetEntityId: 'f1' };
      const made = await storage.cmsDependency.createMany({ data: [link, link] });
      same(made, { count: 2 }, 'two rows with an empty key column are both kept');
      const filled = { ...link, targetFieldKey: 'price' };
      await storage.cmsDependency.createMany({ data: [filled] });
      const clash = await failureOf(() => storage.cmsDependency.createMany({ data: [filled] }), 'same full key twice');
      same(clash.code, uniqueViolation, 'a fully filled key collides');
    },
  },
  {
    name: 'updating or deleting a row that is not there fails with the not-found code',
    async run(storage) {
      const missing = `missing-${freshScope()}`.slice(0, 40);
      same((await failureOf(() => storage.cmsView.update({ where: { id: missing }, data: { title: 'x' } }), 'update')).code, recordNotFound, 'update');
      same((await failureOf(() => storage.cmsAsset.delete({ where: { id: missing } }), 'delete')).code, recordNotFound, 'delete');
      same(await storage.cmsAsset.findUnique({ where: { id: missing } }), null, 'findUnique just returns nothing');
    },
  },
  {
    name: 'a child cannot be created under a parent that does not exist',
    async run(storage) {
      const orphan = { viewId: `none-${freshScope()}`.slice(0, 40), slotName: 'hero', component: 'hero' };
      const refused = await failureOf(() => storage.cmsViewSlot.create({ data: orphan }), 'slot without a view');
      same(refused.code, 'P2003', 'refused as a missing parent');
      same(await storage.cmsViewSlot.findMany({ where: { viewId: orphan.viewId } }), [], 'and nothing was stored');
    },
  },
  {
    name: 'bulk update and delete report how many rows they touched',
    async run(storage) {
      const organizationId = freshScope();
      const view = await storage.cmsView.create({ data: { route: '/bulk', title: 'Bulk', template: 'default', organizationId } });
      await storage.cmsViewSlot.createMany({
        data: ['a', 'b', 'c'].map((slotName, sortOrder) => ({ viewId: view.id, slotName, component: 'text-blocks', sortOrder })),
      });
      const moved = await storage.cmsViewSlot.updateMany({ where: { viewId: view.id, sortOrder: { gte: 1 } }, data: { component: 'faq-accordion' } });
      same(moved, { count: 2 }, 'updateMany count');
      const elsewhere = { viewId: view.id, view: { organizationId: `${organizationId}-other` } };
      same(await storage.cmsViewSlot.updateMany({ where: elsewhere, data: { component: 'hijacked' } }), { count: 0 }, 'updateMany keeps to the scope it is given');
      same(await storage.cmsViewSlot.deleteMany({ where: elsewhere }), { count: 0 }, 'and so does deleteMany');
      same((await storage.cmsViewSlot.findMany({ where: { viewId: view.id } })).length, 3, 'nothing outside the scope was touched');
      const removed = await storage.cmsViewSlot.deleteMany({ where: { viewId: view.id, component: 'faq-accordion', view: { organizationId } } });
      same(removed, { count: 2 }, 'deleteMany count');
      const left = await storage.cmsViewSlot.findMany({ where: { viewId: view.id }, select: { slotName: true } });
      same(left, [{ slotName: 'a' }], 'the rest are untouched');
      same(await storage.cmsViewSlot.deleteMany({ where: { viewId: `${view.id}x` } }), { count: 0 }, 'no match is zero, not a failure');
    },
  },
  {
    name: 'upsert creates the first time and updates after that',
    async run(storage) {
      const organizationId = freshScope();
      const where = { key_organizationId: { key: 'footer', organizationId } };
      const write = () =>
        storage.cmsGlobalSection.upsert({
          where,
          create: { key: 'footer', component: 'made-by-create', props: { from: 'create' }, organizationId },
          update: { props: { from: 'update' } },
        });
      const first = await write();
      same([first.component, first.props], ['made-by-create', { from: 'create' }], 'the first call uses the create data');
      const second = await write();
      same(second.id, first.id, 'the same row both times');
      datesIn(second, ['createdAt', 'updatedAt'], 'the row upsert returns');
      const rows = await storage.cmsGlobalSection.findMany({ where: { organizationId } });
      same(rows.map(row => [row.component, row.props]), [['made-by-create', { from: 'update' }]], 'the second call applies only the update data');

      const otherScope = `${organizationId}-other`;
      const other = await storage.cmsGlobalSection.upsert({
        where: { key_organizationId: { key: 'footer', organizationId: otherScope } },
        create: { key: 'footer', component: 'other-scope', organizationId: otherScope },
        update: { component: 'wrongly-updated' },
      });
      check(other.id !== first.id && other.component === 'other-scope', 'the same key in another scope is a row of its own');
      same((await storage.cmsGlobalSection.findMany({ where: { organizationId } })).map(row => row.component), ['made-by-create'], 'and the first scope is untouched');
    },
  },
  {
    name: 'deleting a row removes the rows that belong to it',
    async run(storage) {
      const organizationId = freshScope();
      const preset = await storage.cmsSectionPreset.create({ data: { sectionType: 'hero', name: 'calm-otter', organizationId, props: {} } });
      const keep = await storage.cmsSectionPreset.create({ data: { sectionType: 'hero', name: 'bold-heron', organizationId, props: {} } });
      for (const presetId of [preset.id, keep.id]) {
        await storage.cmsSectionPresetVersion.create({ data: { presetId, version: 1, props: { tone: 'dark' } } });
      }
      const deleted = await storage.cmsSectionPreset.delete({ where: { id: preset.id } });
      same(deleted.id, preset.id, 'delete returns the row it removed');
      same((await storage.cmsSectionPreset.findMany({ where: { organizationId } })).map(row => row.id), [keep.id], 'the row itself is gone');
      same(await storage.cmsSectionPresetVersion.findMany({ where: { presetId: preset.id } }), [], 'its versions are gone');
      same((await storage.cmsSectionPresetVersion.findMany({ where: { presetId: keep.id } })).length, 1, 'another row keeps its own');
    },
  },
  {
    name: 'a transaction keeps everything or nothing',
    async run(storage) {
      const organizationId = freshScope();
      const data = { route: '/tx', title: 'Tx', template: 'default', organizationId };

      const kept = await storage.$transaction(async tx => {
        const view = await tx.cmsView.create({ data });
        await tx.cmsViewSlot.create({ data: { viewId: view.id, slotName: 'hero', component: 'hero' } });
        const seen = await tx.cmsViewSlot.findMany({ where: { viewId: view.id } });
        same(seen.length, 1, 'a transaction sees its own writes');
        return view;
      });
      same((await storage.cmsViewSlot.findMany({ where: { viewId: kept.id } })).length, 1, 'committed work is visible afterwards');

      const stop = new Error('stop');
      const thrown = await failureOf(
        () =>
          storage.$transaction(async tx => {
            await tx.cmsView.update({ where: { id: kept.id }, data: { title: 'Changed' } });
            await tx.cmsViewSlot.deleteMany({ where: { viewId: kept.id } });
            throw stop;
          }),
        'a transaction whose callback throws',
      );
      check(thrown === stop, 'the callback error is what the caller receives');
      const after = await storage.cmsView.findFirst({ where: { id: kept.id, organizationId }, include: { slots: { orderBy: { sortOrder: 'asc' } } } });
      same({ title: after?.title, slots: (after?.slots as unknown[]).length }, { title: 'Tx', slots: 1 }, 'nothing from the failed transaction was kept');

      const collided = await failureOf(
        () =>
          storage.$transaction(async tx => {
            await tx.cmsView.create({ data: { ...data, route: '/tx-second' } });
            await tx.cmsView.create({ data });
          }),
        'a transaction that hits a duplicate',
      );
      same(collided.code, uniqueViolation, 'the collision reaches the caller with its code');
      same(await storage.cmsView.count({ where: { organizationId } }), 1, 'the write before the collision was not kept');
    },
  },
  {
    name: 'inside a transaction, a duplicate loses everything even when the callback carries on',
    async run(storage) {
      const organizationId = freshScope();
      const data = { route: '/dup', title: 'Dup', template: 'default', organizationId };
      await storage.cmsView.create({ data });
      // Whether the transaction itself reports the failure differs between
      // databases; that nothing from it is kept does not.
      await storage
        .$transaction(async tx => {
          await tx.cmsView.create({ data: { ...data, route: '/before-the-duplicate' } });
          await failureOf(() => tx.cmsView.create({ data }), 'duplicate inside a transaction');
        })
        .catch(() => undefined);
      same(column(await storage.cmsView.findMany({ where: { organizationId } }), 'route'), ['/dup'], 'the write before the duplicate was not kept');
    },
  },
  {
    name: 'stores exactly what it is given: ids, timestamps, list order, nested JSON and awkward text',
    async run(storage) {
      const organizationId = freshScope();
      const given = {
        id: `given-${organizationId}`.slice(0, 40),
        title: `  edge spaces, e\u0301 and é, 😀, a tab\t and a newline\n ${'x'.repeat(300)}  `,
        slug: 'exact',
        summary: '',
        tags: ['zebra', 'apple', 'zebra', ''],
        metadata: { nothing: null, list: [null, 0, false, '', [], {}], empty: {}, nested: { deep: [1.5, -2] } },
        publishedAt: new Date('2026-07-08T09:10:11.123Z'),
        createdAt: new Date('2001-02-03T04:05:06.007Z'),
        updatedAt: new Date('2002-03-04T05:06:07.089Z'),
        organizationId,
      };
      const created = await storage.cmsArtifact.create({ data: given });
      const [read] = await storage.cmsArtifact.findMany({ where: { organizationId } });
      for (const [from, row] of [['create', created], ['a later read', read]] as const) {
        const kept = Object.fromEntries(Object.keys(given).map(key => [key, row[key]]));
        same(kept, given, `what ${from} returns`);
      }
      const emptied = await storage.cmsArtifact.update({ where: { id: given.id }, data: { metadata: {}, tags: [] } });
      same([emptied.metadata, emptied.tags, emptied.summary], [{}, [], ''], 'empty JSON, an empty list and empty text stay what they are, not null');
    },
  },
  {
    name: 'a transaction that succeeds keeps every kind of write it made',
    async run(storage) {
      const organizationId = freshScope();
      const view = await storage.cmsView.create({
        data: {
          route: '/tx-writes', title: 'Before', template: 'default', organizationId,
          slots: { create: ['keep', 'change', 'drop-one', 'drop-many', 'bulk'].map((slotName, sortOrder) => ({ slotName, component: 'c', sortOrder })) },
        },
      });
      const asset = await storage.cmsAsset.create({ data: { filename: 'f', mimeType: 'm', size: 1, storageUrl: 'u', organizationId } });
      const slotId = async (slotName: string) => (await storage.cmsViewSlot.findFirst({ where: { viewId: view.id, slotName } }))?.id;
      const changeId = await slotId('change');

      await storage.$transaction(async tx => {
        await tx.cmsView.update({ where: { id: view.id }, data: { title: 'After' } });
        await tx.cmsViewSlot.update({ where: { id: changeId }, data: { component: 'changed' } });
        await tx.cmsViewSlot.updateMany({ where: { viewId: view.id, slotName: 'bulk' }, data: { component: 'bulk-changed' } });
        await tx.cmsViewSlot.deleteMany({ where: { viewId: view.id, slotName: { in: ['drop-one', 'drop-many'] } } });
        await tx.cmsAsset.delete({ where: { id: asset.id } });
        await tx.cmsViewSlot.createMany({ data: [{ viewId: view.id, slotName: 'added', component: 'new', sortOrder: 9 }] });
      });

      const after = await storage.cmsView.findFirst({ where: { id: view.id }, include: { slots: { orderBy: { sortOrder: 'asc' } } } });
      same(after?.title, 'After', 'the update was kept');
      same(
        (after?.slots as Array<Record<string, unknown>>).map(slot => [slot.slotName, slot.component]),
        [['keep', 'c'], ['change', 'changed'], ['bulk', 'bulk-changed'], ['added', 'new']],
        'updates, bulk updates, bulk deletes and bulk creates were all kept',
      );
      same(await storage.cmsAsset.findFirst({ where: { id: asset.id } }), null, 'the delete was kept');
    },
  },
  {
    name: 'empty, false and never-given values are stored, found and changed like any other',
    async run(storage) {
      const organizationId = freshScope();
      const view = await storage.cmsView.create({
        data: { route: '/values', title: 'Values', template: 'default', organizationId, description: null, customCss: '', publishedAt: null, metadata: { on: false } },
      });
      same([view.description, view.customCss, view.publishedAt, view.isLocked], [null, '', null, false], 'an explicit null, an empty text and a default are all stored');
      const find = async (where: Record<string, unknown>) => column<string>(await storage.cmsView.findMany({ where: { organizationId, ...where } }), 'route');
      same(await find({ isLocked: false }), ['/values'], 'a filter on false finds a row that was never given the column');
      same(await find({ isLocked: true }), [], 'and the opposite filter does not');
      same(await find({ customCss: '' }), ['/values'], 'a filter on empty text finds it');
      same(await find({ status: 'DRAFT' }), ['/values'], 'a filter on a default value finds it');

      const locked = await storage.cmsView.update({ where: { id: view.id }, data: { isLocked: true, description: 'Filled', customCss: '.a{}' } });
      same([locked.isLocked, locked.description], [true, 'Filled'], 'set');
      const cleared = await storage.cmsView.update({ where: { id: view.id }, data: { isLocked: false, description: null, customCss: '' } });
      same([cleared.isLocked, cleared.description, cleared.customCss], [false, null, ''], 'an update to false, to null and to empty text is applied');
      same(await find({ isLocked: false, description: null }), ['/values'], 'and is what a later read finds');

      const artifact = await storage.cmsArtifact.create({ data: { title: 'T', slug: 'values', organizationId, tags: [], summary: null, authorId: null } });
      const links = [
        { artifactId: artifact.id, targetEntityType: 'fabric', targetEntityId: 'f1', targetFieldKey: null, lastCheckedAt: null, isStale: false },
        { artifactId: artifact.id, targetEntityType: 'fabric', targetEntityId: 'f2', targetFieldKey: 'price', isStale: true },
      ];
      same(await storage.cmsDependency.createMany({ data: links }), { count: 2 }, 'createMany accepts explicit nulls');
      same(await storage.cmsDependency.count({ where: { artifactId: artifact.id, isStale: false } }), 1, 'count on false');
      same(await storage.cmsDependency.updateMany({ where: { artifactId: artifact.id, isStale: true }, data: { isStale: false, lastCheckedAt: null } }), { count: 1 }, 'updateMany to false');
      same(await storage.cmsDependency.count({ where: { artifactId: artifact.id, isStale: false } }), 2, 'and both are now found as false');

      const post = { contentItemId: 'values', organizationId, siteId: 'site', destinationId: 'blog', route: '/values', publicationDate: new Date('2026-04-01T00:00:00Z'), tags: [], content: {}, title: null, subtitle: null, publishedAt: null };
      const stored = await storage.cmsPublisherPost.upsert({ where: { contentItemId_organizationId: { contentItemId: 'values', organizationId } }, create: post, update: post });
      same([stored.title, stored.subtitle, stored.publishedAt], [null, null, null], 'upsert accepts explicit nulls');
    },
  },
  {
    name: 'writers arriving together cannot both take one unique key, and a new row is stamped with the present time',
    async run(storage) {
      const organizationId = freshScope();
      const data = { route: '/race', title: 'Race', template: 'default', organizationId };
      const before = Date.now();
      const results = await Promise.allSettled(Array.from({ length: 6 }, () => storage.cmsView.create({ data })));
      const won = results.filter(result => result.status === 'fulfilled');
      same(won.length, 1, 'exactly one writer wins');
      for (const result of results) {
        if (result.status === 'rejected') same((result.reason as { code?: string }).code, uniqueViolation, 'every other writer is refused as a duplicate');
      }
      const rows = await storage.cmsView.findMany({ where: { organizationId } });
      same(rows.length, 1, 'and one row exists');
      const stampedAt = (rows[0].createdAt as Date).getTime();
      const fiveMinutes = 5 * 60 * 1000;
      check(Math.abs(stampedAt - before) < fiveMinutes && Math.abs((rows[0].updatedAt as Date).getTime() - before) < fiveMinutes, 'a generated timestamp is the present time, not hours away');
    },
  },
  {
    name: 'a version-number collision says it is about the version, so the engine can tell it from a name collision',
    async run(storage) {
      const organizationId = freshScope();
      const preset = await storage.cmsSectionPreset.create({ data: { sectionType: 'hero', name: 'calm-otter', organizationId, props: {} } });
      await storage.cmsSectionPresetVersion.create({ data: { presetId: preset.id, version: 1, props: {} } });
      const sameVersion = await failureOf(() => storage.cmsSectionPresetVersion.create({ data: { presetId: preset.id, version: 1, props: {} } }), 'second version 1');
      check(uniqueViolationColumns(sameVersion)?.includes('version'), 'a version collision names the version column');
      const sameName = await failureOf(() => storage.cmsSectionPreset.create({ data: { sectionType: 'hero', name: 'calm-otter', organizationId, props: {} } }), 'second preset of that name');
      const columns = uniqueViolationColumns(sameName);
      check(columns?.includes('name') && !columns.includes('version'), 'a name collision names the name column and not the version');
    },
  },
  {
    name: 'inside a transaction, a missed update fails alone and the rest is kept',
    async run(storage) {
      const organizationId = freshScope();
      await storage.$transaction(async tx => {
        await tx.cmsView.create({ data: { route: '/kept', title: 'Kept', template: 'default', organizationId } });
        const missed = await failureOf(() => tx.cmsView.update({ where: { id: `missing-${organizationId}`.slice(0, 40) }, data: { title: 'x' } }), 'update of a missing row');
        same(missed.code, recordNotFound, 'the missed update fails with the not-found code');
        same(await tx.cmsView.count({ where: { organizationId } }), 1, 'the transaction is still usable');
      });
      same(await storage.cmsView.count({ where: { organizationId } }), 1, 'and its earlier write was kept');
    },
  },
];

// no-test-ok — behaviour cases.
