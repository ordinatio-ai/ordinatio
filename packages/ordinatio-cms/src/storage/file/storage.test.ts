import { describe, expect, it } from 'vitest';
import { CMS_STORAGE_MODELS, CMS_STORAGE_OPERATIONS } from '../manifest';
import { findMissingStorageOperations } from '../postgres';
import { createFileStorage } from './storage';
import { memoryFileStore, type CmsFileStore } from './store';

const view = (route: string, extra: Record<string, unknown> = {}) => ({ route, title: route, template: 'default', organizationId: 'org', ...extra });

function fresh(options: Parameters<typeof createFileStorage>[1] = {}) {
  const store = memoryFileStore();
  return { store, storage: createFileStorage(store, options) };
}

const tick = (ms = 5) => new Promise(resolve => setTimeout(resolve, ms));

describe('file storage as a CMS storage', () => {
  it('offers exactly the operations of the contract, table by table', () => {
    const { storage } = fresh();
    expect(findMissingStorageOperations(storage)).toEqual([]);
    for (const model of CMS_STORAGE_MODELS) {
      expect(Object.keys(storage[model]).sort(), model).toEqual([...CMS_STORAGE_OPERATIONS[model]].sort());
    }
  });

  it('keeps each row as one JSON file named after its id, in a folder named after its table', async () => {
    const { store, storage } = fresh({ now: () => new Date('2026-06-01T10:00:00.000Z') });
    await storage.cmsView.create({ data: { ...view('/'), id: 'home', slots: { create: [{ id: 'home-hero', slotName: 'hero', component: 'hero' }] } } });
    expect(Object.keys(store.snapshot())).toEqual(['cmsView/home.json', 'cmsViewSlot/home-hero.json']);
    expect(JSON.parse(store.snapshot()['cmsView/home.json'])).toEqual({
      id: 'home',
      route: '/',
      title: '/',
      description: null,
      template: 'default',
      status: 'DRAFT',
      metadata: null,
      publishedAt: null,
      organizationId: 'org',
      isLocked: false,
      customCss: null,
      createdAt: '2026-06-01T10:00:00.000Z',
      updatedAt: '2026-06-01T10:00:00.000Z',
    });
  });

  it('reads the files afresh on every call, so outside edits are seen', async () => {
    const { store, storage } = fresh();
    await storage.cmsView.create({ data: { ...view('/'), id: 'home' } });
    const text = store.snapshot()['cmsView/home.json'];
    await store.write('cmsView', 'home.json', text.replace('"title": "/"', '"title": "Edited outside"'));
    expect((await storage.cmsView.findUnique({ where: { id: 'home' } }))?.title).toBe('Edited outside');
    await store.remove('cmsView', 'home.json');
    expect(await storage.cmsView.findMany()).toEqual([]);
  });

  it('writes nothing when an operation is refused', async () => {
    const { store, storage } = fresh();
    await storage.cmsView.create({ data: { ...view('/'), id: 'home' } });
    const before = store.snapshot();
    const refusals: Array<[string, () => Promise<unknown>, string]> = [
      ['an id that is a path', () => storage.cmsView.create({ data: { ...view('/x'), id: '../../etc/passwd' } }), 'CMS_364'],
      ['an id with capitals', () => storage.cmsView.create({ data: { ...view('/x'), id: 'Home' } }), 'CMS_364'],
      ['an id already taken', () => storage.cmsView.create({ data: { ...view('/x'), id: 'home' } }), 'P2002'],
      ['a child moved under a parent that does not exist', async () => {
        await storage.cmsViewSlot.create({ data: { id: 'slot', viewId: 'home', slotName: 'hero', component: 'hero' } });
        return storage.cmsViewSlot.update({ where: { id: 'slot' }, data: { viewId: 'missing' } });
      }, 'P2003'],
      ['a child that fails after its parent was built', () => storage.cmsView.create({ data: { ...view('/y'), slots: { create: [{ slotName: 'a', component: 'c' }, { slotName: 'a', component: 'c' }] } } }), 'P2002'],
      ['a nested write other than create', () => storage.cmsView.create({ data: { ...view('/z'), slots: { connect: [{ id: 's' }] } } }), 'CMS_363'],
      ['one bad row in a bulk create', () => storage.cmsViewSlot.createMany({ data: [{ viewId: 'home', slotName: 'a', component: 'c' }, { viewId: 'missing', slotName: 'b', component: 'c' }] }), 'P2003'],
      ['a bulk update that makes two rows collide', async () => {
        await storage.cmsView.create({ data: { ...view('/two'), id: 'two' } });
        return storage.cmsView.updateMany({ where: { organizationId: 'org' }, data: { route: '/same' } });
      }, 'P2002'],
      ['an unknown option', () => storage.cmsView.findMany({ cursor: { id: 'home' } }), 'CMS_363'],
      ['an update without a unique where', () => storage.cmsView.update({ where: { title: '/' }, data: { title: 'x' } }), 'CMS_363'],
    ];
    for (const [name, work, code] of refusals) {
      await expect(work(), name).rejects.toMatchObject({ code });
    }
    await storage.cmsView.updateMany({ where: { id: 'two' }, data: { status: 'VERIFIED' } });
    expect(Object.keys(store.snapshot())).toEqual(['cmsView/home.json', 'cmsView/two.json', 'cmsViewSlot/slot.json']);
    expect(store.snapshot()['cmsView/home.json']).toBe(before['cmsView/home.json']);
    expect(JSON.parse(store.snapshot()['cmsViewSlot/slot.json']).viewId).toBe('home');
  });

  it('skips duplicates in a bulk create only when asked, and stores what it kept', async () => {
    const { store, storage } = fresh();
    await storage.cmsView.create({ data: { ...view('/'), id: 'home' } });
    const rows = ['a', 'b', 'a'].map(slotName => ({ viewId: 'home', slotName, component: 'c' }));
    await expect(storage.cmsViewSlot.createMany({ data: rows })).rejects.toMatchObject({ code: 'P2002', meta: { target: ['viewId', 'slotName'] } });
    expect(Object.keys(store.snapshot())).toEqual(['cmsView/home.json']);
    expect(await storage.cmsViewSlot.createMany({ data: rows, skipDuplicates: true })).toEqual({ count: 2 });
    expect((await storage.cmsViewSlot.findMany({ orderBy: { slotName: 'asc' } })).map(row => row.slotName)).toEqual(['a', 'b']);
    expect(Object.keys(store.snapshot()).filter(path => path.startsWith('cmsViewSlot/'))).toHaveLength(2);

    const withBadRow = [{ viewId: 'home', slotName: 'c', component: 'c' }, { viewId: 'missing', slotName: 'd', component: 'c' }];
    await expect(storage.cmsViewSlot.createMany({ data: withBadRow, skipDuplicates: true })).rejects.toMatchObject({ code: 'P2003' });
    expect(await storage.cmsViewSlot.createMany({ data: { viewId: 'home', slotName: 'single', component: 'c' } })).toEqual({ count: 1 });
    expect((await storage.cmsViewSlot.findMany()).map(row => row.slotName).sort()).toEqual(['a', 'b', 'single']);
  });

  it('lets two rows share a unique key when part of it is empty, and refuses them when it is filled', async () => {
    const { storage } = fresh();
    const artifact = await storage.cmsArtifact.create({ data: { id: 'art', title: 'T', slug: 's' } });
    const link = { artifactId: artifact.id, targetEntityType: 'fabric', targetEntityId: 'f1' };
    expect(await storage.cmsDependency.createMany({ data: [link, link] })).toEqual({ count: 2 });
    await storage.cmsDependency.createMany({ data: [{ ...link, targetFieldKey: 'price' }] });
    await expect(storage.cmsDependency.createMany({ data: [{ ...link, targetFieldKey: 'price' }] })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('refuses a nested write it cannot do in full, and gives a nested child its parent', async () => {
    const { store, storage } = fresh();
    const attempt = (slots: unknown) => storage.cmsView.create({ data: { ...view('/n'), id: 'n', slots } });
    await expect(attempt({ create: [{ slotName: 'a', component: 'c' }], connect: [{ id: 'x' }] })).rejects.toMatchObject({ code: 'CMS_363' });
    await expect(attempt({ create: ['not an object'] })).rejects.toMatchObject({ code: 'CMS_363' });
    await expect(storage.cmsViewSlot.create({ data: { slotName: 'a', component: 'c', viewId: 'n', view: { create: view('/p') } } })).rejects.toMatchObject({ code: 'CMS_363' });
    await expect(storage.cmsView.create({ data: 'nope' as never })).rejects.toMatchObject({ code: 'CMS_363' });
    await expect(storage.cmsView.updateMany({ where: {}, data: 'nope' as never })).resolves.toEqual({ count: 0 });
    expect(store.snapshot()).toEqual({});

    await storage.cmsView.create({ data: { ...view('/other'), id: 'other' } });
    await attempt({ create: { slotName: 'only', component: 'c', viewId: 'other' } });
    expect((await storage.cmsViewSlot.findMany()).map(row => [row.slotName, row.viewId])).toEqual([['only', 'n']]);
    expect(await storage.cmsView.findFirst({ where: { route: '/nowhere' } })).toBeNull();
  });

  it('lets only one of two simultaneous writers take a unique key', async () => {
    const { storage } = fresh();
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => storage.cmsView.create({ data: view('/race') })));
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    for (const result of results) {
      if (result.status === 'rejected') expect(result.reason).toMatchObject({ code: 'P2002' });
    }
    expect(await storage.cmsView.count({ where: { route: '/race' } })).toBe(1);
  });

  it('keeps every write when many arrive at once', async () => {
    const { storage } = fresh();
    await storage.cmsView.create({ data: { ...view('/'), id: 'home' } });
    await Promise.all(Array.from({ length: 10 }, (_, index) => storage.cmsViewSlot.create({ data: { viewId: 'home', slotName: `slot-${index}`, component: 'c', sortOrder: index } })));
    const page = await storage.cmsView.findUnique({ where: { id: 'home' }, include: { slots: { orderBy: { sortOrder: 'asc' } } } });
    expect((page?.slots as unknown[]).length).toBe(10);
  });
});

describe('each write operation', () => {
  it('update and delete need the row to exist; the bulk forms report how many they touched', async () => {
    const { store, storage } = fresh();
    await storage.cmsView.create({ data: { ...view('/a'), id: 'a' } });
    await storage.cmsView.create({ data: { ...view('/b'), id: 'b' } });
    await expect(storage.cmsView.update({ where: { id: 'nope' }, data: { title: 'x' } })).rejects.toMatchObject({ name: 'CmsStorageFailure', code: 'P2025', meta: { modelName: 'cmsView' } });
    await expect(storage.cmsAsset.delete({ where: { id: 'nope' } })).rejects.toMatchObject({ code: 'P2025' });
    expect(await storage.cmsView.updateMany({ where: { route: { in: ['/a', '/b'] } }, data: { status: 'VERIFIED' } })).toEqual({ count: 2 });
    expect(await storage.cmsView.updateMany({ where: { route: '/none' }, data: { status: 'DRAFT' } })).toEqual({ count: 0 });
    expect((await storage.cmsView.findMany({ orderBy: { route: 'asc' } })).map(row => row.status)).toEqual(['VERIFIED', 'VERIFIED']);
    expect(Object.keys(store.snapshot())).toHaveLength(2);
  });

  it('upsert takes the create data for a new row and the update data for an existing one', async () => {
    const { storage } = fresh();
    const where = { key_organizationId: { key: 'footer', organizationId: 'org' } };
    const write = () => storage.cmsGlobalSection.upsert({ where, create: { key: 'footer', component: 'created', organizationId: 'org' }, update: { component: 'updated' } });
    expect((await write()).component).toBe('created');
    expect((await write()).component).toBe('updated');
    expect(await storage.cmsGlobalSection.findMany()).toHaveLength(1);
  });

  it('delete returns the row, removes its file and its children; deleteMany removes only what matches', async () => {
    const { store, storage } = fresh();
    const preset = (id: string) => storage.cmsSectionPreset.create({ data: { id, sectionType: 'hero', name: id, organizationId: 'org', props: {} } });
    await preset('one');
    await preset('two');
    for (const presetId of ['one', 'one', 'two']) await storage.cmsSectionPresetVersion.create({ data: { presetId, version: (await storage.cmsSectionPresetVersion.findMany({ where: { presetId } })).length + 1, props: {} } });
    expect(await storage.cmsSectionPreset.delete({ where: { id: 'one' } })).toMatchObject({ id: 'one', name: 'one' });
    const left = Object.keys(store.snapshot());
    expect(left.filter(path => path.startsWith('cmsSectionPreset/'))).toEqual(['cmsSectionPreset/two.json']);
    expect(left.filter(path => path.startsWith('cmsSectionPresetVersion/'))).toHaveLength(1);

    await storage.cmsView.create({ data: { ...view('/'), id: 'home', slots: { create: [{ slotName: 'a', component: 'x' }, { slotName: 'b', component: 'y' }] } } });
    expect(await storage.cmsViewSlot.deleteMany({ where: { component: 'x' } })).toEqual({ count: 1 });
    expect((await storage.cmsViewSlot.findMany()).map(row => row.slotName)).toEqual(['b']);
  });

  it('counts and groups', async () => {
    const { storage } = fresh();
    for (const [name, sectionType] of [['a', 'hero'], ['b', 'hero'], ['c', 'footer']]) {
      await storage.cmsSectionPreset.create({ data: { sectionType, name, organizationId: name === 'c' ? 'other' : 'org', props: {} } });
    }
    expect(await storage.cmsSectionPreset.groupBy({ by: ['sectionType'], where: { organizationId: 'org' }, _count: true })).toEqual([{ sectionType: 'hero', _count: 2 }]);
    expect(await storage.cmsView.count()).toBe(0);
  });
});

describe('reads while files are being written', () => {
  function slowStore() {
    const memory = memoryFileStore();
    const slow: CmsFileStore = { ...memory, write: async (folder, name, text) => (await tick(15), memory.write(folder, name, text)) };
    return { memory, slow };
  }

  it('never show half of a multi-file write', async () => {
    const { slow } = slowStore();
    const storage = createFileStorage(slow);
    const seen: number[] = [];
    const writing = storage.$transaction(async tx => {
      await tx.cmsView.create({ data: { ...view('/a'), id: 'a' } });
      await tx.cmsView.create({ data: { ...view('/b'), id: 'b' } });
      await tx.cmsView.create({ data: { ...view('/c'), id: 'c' } });
    });
    const reading = (async () => {
      for (let attempt = 0; attempt < 12; attempt += 1) {
        seen.push(await storage.cmsView.count());
        await tick(4);
      }
    })();
    await Promise.all([writing, reading]);
    expect(new Set(seen)).toEqual(new Set([0, 3]));
    expect(seen.filter(count => count !== 0 && count !== 3)).toEqual([]);
  });

  it('never show half of a single operation that writes several files', async () => {
    const { slow } = slowStore();
    const storage = createFileStorage(slow);
    const seen: Array<number | undefined> = [];
    const writing = storage.cmsView.create({ data: { ...view('/'), id: 'home', slots: { create: [{ slotName: 'a', component: 'x' }, { slotName: 'b', component: 'y' }] } } });
    const reading = (async () => {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const page = await storage.cmsView.findUnique({ where: { id: 'home' }, include: { slots: { orderBy: { sortOrder: 'asc' } } } });
        seen.push(page ? (page.slots as unknown[]).length : undefined);
        await tick(4);
      }
    })();
    await Promise.all([writing, reading]);
    expect(seen.filter(count => count !== undefined && count !== 2)).toEqual([]);
    expect(seen).toContain(2);
  });
});

describe('transactions on file storage', () => {
  it('writes files only when the whole transaction succeeds', async () => {
    const { store, storage } = fresh();
    let filesDuring: string[] = [];
    await storage.$transaction(async tx => {
      await tx.cmsView.create({ data: { ...view('/'), id: 'home' } });
      await tx.cmsViewSlot.create({ data: { viewId: 'home', slotName: 'hero', component: 'hero' } });
      filesDuring = Object.keys(store.snapshot());
    });
    expect(filesDuring).toEqual([]);
    expect(Object.keys(store.snapshot())).toHaveLength(2);
  });

  it('keeps nothing once any statement has failed, even if the callback carries on', async () => {
    const { store, storage } = fresh();
    await storage.cmsView.create({ data: { ...view('/'), id: 'home' } });
    const before = store.snapshot();
    const attempt = storage.$transaction(async tx => {
      await tx.cmsView.update({ where: { id: 'home' }, data: { title: 'Changed' } });
      await tx.cmsView.create({ data: { ...view('/'), id: 'clash' } }).catch(() => undefined);
      await expect(tx.cmsView.findMany()).rejects.toMatchObject({ code: 'P2002' });
      return 'looks fine';
    });
    await expect(attempt).rejects.toMatchObject({ code: 'P2002' });
    expect(store.snapshot()).toEqual(before);
  });

  it('carries on after a statement that found no row or was refused, keeping none of that statement', async () => {
    const { storage } = fresh();
    await storage.$transaction(async tx => {
      await tx.cmsView.create({ data: { ...view('/kept'), id: 'kept' } });
      await expect(tx.cmsView.update({ where: { id: 'nope' }, data: { title: 'x' } })).rejects.toMatchObject({ code: 'P2025' });
      await expect(tx.cmsView.findMany({ cursor: { id: 'kept' } })).rejects.toMatchObject({ code: 'CMS_363' });
      await expect(tx.cmsView.create({ data: { ...view('/half'), id: 'half', slots: { create: [{ slotName: 'ok', component: 'c' }, { slotName: 'bad', component: 5 }] } } })).rejects.toMatchObject({ code: 'CMS_364' });
      expect((await tx.cmsView.findMany()).map(row => row.id)).toEqual(['kept']);
      expect(await tx.cmsViewSlot.findMany()).toEqual([]);
    });
    expect((await storage.cmsView.findMany()).map(row => row.id)).toEqual(['kept']);
  });

  it('reads back its own changes before it finishes', async () => {
    const { storage } = fresh();
    await storage.cmsView.create({ data: { ...view('/a'), id: 'a' } });
    await storage.cmsView.create({ data: { ...view('/b'), id: 'b' } });
    await storage.$transaction(async tx => {
      expect((await tx.cmsView.findMany()).map(row => row.id)).toEqual(['a', 'b']);
      await tx.cmsView.updateMany({ where: { id: 'b' }, data: { title: 'B2' } });
      await tx.cmsView.create({ data: { ...view('/c'), id: 'c' } });
      expect((await tx.cmsView.findMany()).map(row => [row.id, row.title])).toEqual([['a', '/a'], ['b', 'B2'], ['c', '/c']]);
      await tx.cmsView.updateMany({ where: { id: 'a' }, data: { route: '/gone' } });
      await tx.cmsView.create({ data: { ...view('/a'), id: 'a2' } });
    });
    expect((await storage.cmsView.findMany({ orderBy: { id: 'asc' } })).map(row => row.route)).toEqual(['/gone', '/a', '/b', '/c']);
  });

  it('reads back a delete made earlier in the same transaction', async () => {
    const { storage } = fresh();
    await storage.cmsAsset.create({ data: { id: 'one', filename: 'f', mimeType: 'm', size: 1, storageUrl: 'u' } });
    await storage.$transaction(async tx => {
      expect(await tx.cmsAsset.findMany()).toHaveLength(1);
      await tx.cmsAsset.delete({ where: { id: 'one' } });
      expect(await tx.cmsAsset.findMany()).toEqual([]);
    });
  });

  it('refuses a statement that is still running when the transaction starts saving', async () => {
    const memory = memoryFileStore();
    const slow: CmsFileStore = { ...memory, write: async (folder, name, text) => (await tick(10), memory.write(folder, name, text)) };
    const storage = createFileStorage(slow);
    let late: Promise<unknown> = Promise.resolve();
    await storage.$transaction(async tx => {
      await tx.cmsView.create({ data: { ...view('/a'), id: 'a', slots: { create: [{ id: 'a-slot', slotName: 's', component: 'c' }] } } });
      late = tick(5).then(() => tx.cmsView.create({ data: { ...view('/late'), id: 'late', slots: { create: [{ id: 'late-slot', slotName: 's', component: 'c' }] } } }));
      late.catch(() => undefined);
    });
    await expect(late).rejects.toMatchObject({ code: 'CMS_363' });
    expect(Object.keys(memory.snapshot())).toEqual(['cmsView/a.json', 'cmsViewSlot/a-slot.json']);
  });

  it('keeps nothing once a statement pointed at a parent that does not exist, even if the callback carries on', async () => {
    const { store, storage } = fresh();
    const attempt = storage.$transaction(async tx => {
      await tx.cmsView.create({ data: { ...view('/kept'), id: 'kept' } });
      await tx.cmsViewSlot.create({ data: { viewId: 'missing', slotName: 's', component: 'c' } }).catch(() => undefined);
      await tx.cmsView.create({ data: { ...view('/after'), id: 'after' } }).catch(() => undefined);
    });
    await expect(attempt).rejects.toMatchObject({ code: 'P2003' });
    expect(store.snapshot()).toEqual({});
  });

  it('refuses a handle that outlives its transaction', async () => {
    const { storage } = fresh();
    let leaked: Parameters<Parameters<typeof storage.$transaction>[0]>[0] | undefined;
    await storage.$transaction(async tx => {
      leaked = tx;
    });
    await expect(leaked!.cmsView.findMany()).rejects.toMatchObject({ code: 'CMS_363' });
  });

  it('lets reads through the storage itself continue during a transaction, seeing the content from before it', async () => {
    const { storage } = fresh();
    await storage.$transaction(async tx => {
      await tx.cmsView.create({ data: view('/inside') });
      expect(await storage.cmsView.count()).toBe(0);
    });
    expect(await storage.cmsView.count()).toBe(1);
  });

  it('gives a write made around the transaction a clear failure instead of waiting forever', async () => {
    const { storage } = fresh({ lockWaitMs: 20 });
    const attempt = storage.$transaction(async () => {
      await storage.cmsView.create({ data: view('/outside-handle') });
    });
    await expect(attempt).rejects.toMatchObject({ code: 'CMS_367' });
    await expect(storage.cmsView.create({ data: view('/afterwards') })).resolves.toMatchObject({ route: '/afterwards' });
  });

  it('runs transactions one after another', async () => {
    const { storage } = fresh();
    const order: string[] = [];
    const run = (name: string, ms: number) =>
      storage.$transaction(async tx => {
        order.push(`${name} start`);
        const count = await tx.cmsView.count();
        await tick(ms);
        await tx.cmsView.create({ data: view(`/${name}-${count}`) });
        order.push(`${name} end`);
      });
    await Promise.all([run('a', 15), run('b', 1)]);
    expect(order).toEqual(['a start', 'a end', 'b start', 'b end']);
    expect((await storage.cmsView.findMany({ orderBy: { route: 'asc' } })).map(row => row.route)).toEqual(['/a-0', '/b-1']);
  });

  it('reports a failed write to disk and leaves the files as they were', async () => {
    const memory = memoryFileStore();
    const seeded = createFileStorage(memory);
    await seeded.cmsView.create({ data: { ...view('/'), id: 'home' } });
    const before = memory.snapshot();
    let writes = 0;
    const failing: CmsFileStore = { ...memory, write: (folder, name, text) => ((writes += 1) === 2 ? Promise.reject(new Error('disk full')) : memory.write(folder, name, text)) };
    const storage = createFileStorage(failing);
    const attempt = storage.$transaction(async tx => {
      await tx.cmsView.update({ where: { id: 'home' }, data: { title: 'Changed' } });
      await tx.cmsViewSlot.create({ data: { viewId: 'home', slotName: 'hero', component: 'hero' } });
    });
    await expect(attempt).rejects.toMatchObject({ code: 'CMS_366' });
    expect(memory.snapshot()).toEqual(before);
    await expect(storage.cmsView.update({ where: { id: 'home' }, data: { title: 'Works again' } })).resolves.toMatchObject({ title: 'Works again' });
  });
});
