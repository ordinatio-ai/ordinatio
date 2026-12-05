import { describe, expect, it } from 'vitest';
import { buildRow, serializeRow } from './rows';
import { CMS_TABLES } from './schema';
import { memoryFileStore, type CmsFileStore } from './store';
import { WorkingSet } from './working-set';

const NOW = new Date('2026-06-01T10:00:00.000Z');
const views = CMS_TABLES.cmsView;
const viewRow = (id: string, extra: Record<string, unknown> = {}) => buildRow(views, { id, route: `/${id}`, title: id, template: 'default', ...extra }, NOW);
const fileOf = (id: string, extra: Record<string, unknown> = {}) => serializeRow(views, viewRow(id, extra));

async function loaded(store: CmsFileStore): Promise<WorkingSet> {
  const set = new WorkingSet(store);
  await set.load(['cmsView', 'cmsViewSlot']);
  return set;
}

describe('loading rows from files', () => {
  it('reads every row file and ignores what is not one', async () => {
    const store = memoryFileStore({
      'cmsView/b.json': fileOf('b'),
      'cmsView/a.json': fileOf('a'),
      'cmsView/README.md': 'notes',
      'cmsView/.a.json.writing': 'half',
      'cmsView/.hidden.json': '{}',
    });
    const set = await loaded(store);
    expect(set.rows('cmsView').map(row => row.id)).toEqual(['a', 'b']);
    expect(set.get('cmsView', 'a')?.title).toBe('a');
    expect(set.get('cmsView', 42)).toBeUndefined();
    expect(set.rows('cmsViewSlot')).toEqual([]);
  });

  it('orders rows oldest first, then by id', async () => {
    const store = memoryFileStore({
      'cmsView/z.json': fileOf('z', { createdAt: new Date('2026-01-01T00:00:00Z') }),
      'cmsView/b.json': fileOf('b'),
      'cmsView/a.json': fileOf('a'),
    });
    expect((await loaded(store)).rows('cmsView').map(row => row.id)).toEqual(['z', 'a', 'b']);
  });

  it('refuses a row file whose name cannot be an id, or whose content is not a row', async () => {
    await expect(loaded(memoryFileStore({ 'cmsView/my page.json': fileOf('a') }))).rejects.toMatchObject({
      code: 'CMS_365',
      context: { path: 'cmsView/my page.json', reason: 'the file name is not a usable id' },
    });
    await expect(loaded(memoryFileStore({ 'cmsView/a.json': fileOf('b') }))).rejects.toMatchObject({ code: 'CMS_365', context: { path: 'cmsView/a.json' } });
  });

  it('fails loudly when asked for a table it did not load', async () => {
    const set = new WorkingSet(memoryFileStore());
    await set.load(['cmsView']);
    expect(() => set.rows('cmsAsset')).toThrow(/cmsAsset was not loaded/);
  });
});

describe('writing changes back', () => {
  it('writes only rows that changed, and removes deleted ones', async () => {
    const handFormatted = JSON.stringify(JSON.parse(fileOf('hand')));
    const store = memoryFileStore({ 'cmsView/keep.json': fileOf('keep'), 'cmsView/hand.json': handFormatted, 'cmsView/gone.json': fileOf('gone'), 'cmsView/edit.json': fileOf('edit') });
    const writes: string[] = [];
    const removes: string[] = [];
    const spy: CmsFileStore = {
      ...store,
      write: (folder, name, text) => (writes.push(name), store.write(folder, name, text)),
      remove: (folder, name) => (removes.push(name), store.remove(folder, name)),
    };
    const set = await loaded(spy);
    set.put('cmsView', { ...set.get('cmsView', 'edit')!, title: 'Edited' });
    set.put('cmsView', viewRow('new'));
    set.remove('cmsView', 'gone');
    await set.flush();

    expect(writes.sort()).toEqual(['edit.json', 'new.json']);
    expect(removes).toEqual(['gone.json']);
    expect(store.snapshot()['cmsView/hand.json']).toBe(handFormatted);
    expect(store.snapshot()['cmsView/edit.json']).toBe(fileOf('edit', { title: 'Edited' }));
    expect(Object.keys(store.snapshot())).toEqual(['cmsView/edit.json', 'cmsView/hand.json', 'cmsView/keep.json', 'cmsView/new.json']);
  });

  it('puts every file back as it was when a write fails partway', async () => {
    const handFormatted = JSON.stringify(JSON.parse(fileOf('a')));
    const store = memoryFileStore({ 'cmsView/a.json': handFormatted, 'cmsView/b.json': fileOf('b'), 'cmsView/c.json': fileOf('c') });
    const before = store.snapshot();
    let calls = 0;
    const failing: CmsFileStore = {
      ...store,
      write: (folder, name, text) => ((calls += 1) === 3 ? Promise.reject(new Error('disk full')) : store.write(folder, name, text)),
    };
    const set = await loaded(failing);
    set.put('cmsView', { ...set.get('cmsView', 'a')!, title: 'A2' });
    set.put('cmsView', viewRow('added'));
    set.put('cmsView', { ...set.get('cmsView', 'c')!, title: 'C2' });

    await expect(set.flush()).rejects.toMatchObject({ code: 'CMS_366', description: expect.stringContaining('put back as they were'), context: { error: 'disk full', filesChangedBeforeFailure: 2, notRestored: [] } });
    expect(store.snapshot()).toEqual(before);
  });

  it('removes a file it had just created when a later write fails', async () => {
    const store = memoryFileStore({ 'cmsView/a.json': fileOf('a') });
    const before = store.snapshot();
    let writes = 0;
    const failing: CmsFileStore = { ...store, write: (folder, name, text) => ((writes += 1) === 2 ? Promise.reject(new Error('disk full')) : store.write(folder, name, text)) };
    const set = await loaded(failing);
    set.put('cmsView', viewRow('parent'));
    set.put('cmsViewSlot', buildRow(CMS_TABLES.cmsViewSlot, { id: 'child', viewId: 'parent', slotName: 'hero', component: 'hero' }, NOW));
    await expect(set.flush()).rejects.toMatchObject({ code: 'CMS_366', context: { filesChangedBeforeFailure: 1, notRestored: [] } });
    expect(store.snapshot()).toEqual(before);
  });

  it('names a written file it could not put back, and puts a deleted hand-formatted file back exactly', async () => {
    const handFormatted = JSON.stringify(JSON.parse(fileOf('a')));
    const store = memoryFileStore({ 'cmsView/a.json': handFormatted, 'cmsView/b.json': fileOf('b') });
    let writes = 0;
    const failing: CmsFileStore = { ...store, write: (folder, name, text) => ((writes += 1) === 1 ? store.write(folder, name, text) : Promise.reject(new Error('disk full'))) };
    const set = await loaded(failing);
    set.put('cmsView', { ...set.get('cmsView', 'b')!, title: 'B2' });
    set.put('cmsViewSlot', buildRow(CMS_TABLES.cmsViewSlot, { id: 's', viewId: 'b', slotName: 'hero', component: 'hero' }, NOW));
    await expect(set.flush()).rejects.toMatchObject({ code: 'CMS_366', context: { notRestored: [{ path: 'cmsView/b.json', error: 'disk full' }] } });

    const second = memoryFileStore({ 'cmsView/a.json': handFormatted });
    let calls = 0;
    const failsOnce: CmsFileStore = { ...second, write: (folder, name, text) => ((calls += 1) === 1 ? Promise.reject(new Error('disk full')) : second.write(folder, name, text)) };
    const removing = await loaded(failsOnce);
    removing.remove('cmsView', 'a');
    removing.put('cmsViewSlot', buildRow(CMS_TABLES.cmsViewSlot, { id: 's', viewId: 'x', slotName: 'hero', component: 'hero' }, NOW));
    await expect(removing.flush()).rejects.toMatchObject({ code: 'CMS_366', context: { notRestored: [] } });
    expect(second.snapshot()).toEqual({ 'cmsView/a.json': handFormatted });
  });

  it('tracks which row holds each unique value as rows are added, changed, removed and restored', async () => {
    const set = await loaded(memoryFileStore({ 'cmsView/a.json': fileOf('a') }));
    const key = ['route', 'organizationId'];
    expect(set.holderOf('cmsView', key, viewRow('other', { route: '/a' }))).toBe('a');
    expect(set.holderOf('cmsView', key, set.get('cmsView', 'a')!)).toBeUndefined();
    expect(set.holderOf('cmsView', key, viewRow('other', { route: '/free' }))).toBeUndefined();

    const undo = set.checkpoint();
    set.put('cmsView', { ...set.get('cmsView', 'a')!, route: '/moved' });
    expect(set.holderOf('cmsView', key, viewRow('other', { route: '/a' }))).toBeUndefined();
    expect(set.holderOf('cmsView', key, viewRow('other', { route: '/moved' }))).toBe('a');
    set.remove('cmsView', 'a');
    expect(set.holderOf('cmsView', key, viewRow('other', { route: '/moved' }))).toBeUndefined();
    expect(set.rows('cmsView')).toEqual([]);
    undo();
    expect(set.holderOf('cmsView', key, viewRow('other', { route: '/a' }))).toBe('a');
    expect(set.holderOf('cmsView', ['id'], viewRow('a'))).toBeUndefined();
    expect(set.holderOf('cmsView', ['id'], { ...viewRow('b'), id: 'a', marker: true })).toBeUndefined();
  });

  it('never counts an empty part of a key as taken', async () => {
    const set = new WorkingSet(memoryFileStore());
    await set.load(['cmsDependency']);
    const link = (id: string, targetFieldKey: string | null) => buildRow(CMS_TABLES.cmsDependency, { id, artifactId: 'x', targetEntityType: 't', targetEntityId: 'e', targetFieldKey }, NOW);
    const key = ['artifactId', 'targetEntityType', 'targetEntityId', 'targetFieldKey'];
    set.put('cmsDependency', link('one', null));
    set.put('cmsDependency', link('two', 'price'));
    expect(set.holderOf('cmsDependency', key, link('three', null))).toBeUndefined();
    expect(set.holderOf('cmsDependency', key, link('three', 'price'))).toBe('two');
  });

  it('marks a checkpoint and returns to it without walking the tables, so cost does not grow with their size', async () => {
    const set = await loaded(memoryFileStore({ 'cmsView/a.json': fileOf('a'), 'cmsView/b.json': fileOf('b') }));
    const tables = (set as unknown as { tables: Map<string, Map<string, unknown>> }).tables;
    const rows = tables.get('cmsView')!;
    const walked = () => {
      throw new Error('walked every row');
    };
    const guarded = new Proxy(rows, {
      get(target, property) {
        if (property === 'values' || property === 'entries' || property === 'keys' || property === 'forEach' || property === Symbol.iterator) return walked;
        const value: unknown = Reflect.get(target, property, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    tables.set('cmsView', guarded);

    const undo = set.checkpoint();
    set.put('cmsView', { ...set.get('cmsView', 'a')!, title: 'Changed' });
    set.put('cmsView', viewRow('c'));
    set.remove('cmsView', 'b');
    undo();

    tables.set('cmsView', rows);
    expect(set.rows('cmsView').map(row => [row.id, row.title])).toEqual([['a', 'a'], ['b', 'b']]);
  });

  it('undoes only back to the latest checkpoint', async () => {
    const set = await loaded(memoryFileStore({ 'cmsView/a.json': fileOf('a') }));
    set.checkpoint();
    set.put('cmsView', viewRow('kept'));
    const undo = set.checkpoint();
    set.put('cmsView', viewRow('dropped'));
    set.put('cmsView', { ...set.get('cmsView', 'kept')!, title: 'Edited' });
    undo();
    expect(set.rows('cmsView').map(row => [row.id, row.title])).toEqual([['a', 'a'], ['kept', 'kept']]);
  });

  it('can return to an earlier state of its rows', async () => {
    const set = await loaded(memoryFileStore({ 'cmsView/a.json': fileOf('a') }));
    const undo = set.checkpoint();
    set.put('cmsView', { ...set.get('cmsView', 'a')!, title: 'Changed' });
    set.put('cmsView', viewRow('b'));
    set.remove('cmsView', 'a');
    expect(set.rows('cmsView').map(row => row.id)).toEqual(['b']);
    undo();
    expect(set.rows('cmsView').map(row => [row.id, row.title])).toEqual([['a', 'a']]);
  });

  it('skips a file that vanished between being listed and being read', async () => {
    const store = memoryFileStore({ 'cmsView/a.json': fileOf('a'), 'cmsView/b.json': fileOf('b') });
    const racing: CmsFileStore = { ...store, read: (folder, name) => (name === 'a.json' ? Promise.resolve(null) : store.read(folder, name)) };
    expect((await loaded(racing)).rows('cmsView').map(row => row.id)).toEqual(['b']);
  });

  it('puts a deleted file back too, and says which files it could not restore', async () => {
    const store = memoryFileStore({ 'cmsView/a.json': fileOf('a'), 'cmsView/b.json': fileOf('b') });
    const before = store.snapshot();
    const slotRow = buildRow(CMS_TABLES.cmsViewSlot, { id: 's', viewId: 'b', slotName: 'hero', component: 'hero' }, NOW);

    // The view is removed first, then the slot write fails.
    const failing: CmsFileStore = { ...store, write: () => Promise.reject(new Error('disk full')) };
    const set = await loaded(failing);
    set.remove('cmsView', 'a');
    set.put('cmsViewSlot', slotRow);
    await expect(set.flush()).rejects.toMatchObject({ code: 'CMS_366', context: { error: 'disk full', filesChangedBeforeFailure: 1, notRestored: [{ path: 'cmsView/a.json', error: 'disk full' }] } });
    expect(Object.keys(store.snapshot())).toEqual(['cmsView/b.json']);

    // The same failure, but putting the removed file back works.
    await store.write('cmsView', 'a.json', before['cmsView/a.json']);
    let writes = 0;
    const failingOnce: CmsFileStore = { ...store, write: (folder, name, text) => ((writes += 1) === 1 ? Promise.reject(new Error('disk full')) : store.write(folder, name, text)) };
    const second = await loaded(failingOnce);
    second.remove('cmsView', 'a');
    second.put('cmsViewSlot', slotRow);
    await expect(second.flush()).rejects.toMatchObject({ code: 'CMS_366', context: { filesChangedBeforeFailure: 1, notRestored: [] } });
    expect(store.snapshot()).toEqual(before);
  });
});
