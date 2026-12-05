import { describe, expect, it } from 'vitest';
import { CMS_STORAGE_BEHAVIOR, columnsNeverFilled, seedFullCmsContent } from './behavior';
import { copyCmsContent } from './copy';
import { createFileStorage } from './file/storage';
import { memoryFileStore } from './file/store';
import { CMS_TABLES } from './file/schema';
import { CMS_STORAGE_MODELS } from './manifest';
import type { CmsStorage } from './types';

async function seededSite(): Promise<{ storage: CmsStorage; files: () => Record<string, string> }> {
  const store = memoryFileStore();
  const storage = createFileStorage(store);
  for (const behaviour of CMS_STORAGE_BEHAVIOR) await behaviour.run(storage);
  await seedFullCmsContent(storage);
  return { storage, files: () => store.snapshot() };
}

describe('copying CMS content between storages', () => {
  it('copies every row of every table, leaving each file byte for byte the same', async () => {
    const source = await seededSite();
    const targetStore = memoryFileStore();
    const target = createFileStorage(targetStore);

    const copied = await target.$transaction(tx => copyCmsContent(source.storage, tx));

    expect(Object.keys(copied).sort()).toEqual([...CMS_STORAGE_MODELS].sort());
    for (const model of CMS_STORAGE_MODELS) expect(copied[model], model).toBeGreaterThan(0);
    expect(Object.values(copied).reduce((sum, count) => sum + count, 0)).toBe(Object.keys(source.files()).length);
    expect(targetStore.snapshot()).toEqual(source.files());
  });

  it('the sample it is proven on leaves no column of any table empty', async () => {
    const full = createFileStorage(memoryFileStore());
    await seedFullCmsContent(full);
    expect(await columnsNeverFilled(full)).toEqual([]);
    expect(await columnsNeverFilled(createFileStorage(memoryFileStore()))).toHaveLength(Object.values(CMS_TABLES).reduce((sum, table) => sum + table.columns.length, 0));
    const partial = createFileStorage(memoryFileStore());
    await partial.cmsPageTemplate.create({ data: { name: 'Bare', slots: [{ slotName: 'main' }] } });
    expect((await columnsNeverFilled(partial)).filter(name => name.startsWith('cmsPageTemplate.'))).toEqual(['cmsPageTemplate.description', 'cmsPageTemplate.collectionSlug']);
  });

  it.each(CMS_STORAGE_MODELS)('refuses a destination that already holds a %s row, and changes nothing in it', async model => {
    const source = await seededSite();
    const occupiedStore = memoryFileStore();
    await seedFullCmsContent(createFileStorage(occupiedStore), 'already-here');
    const onlyThisTable = memoryFileStore(Object.fromEntries(Object.entries(occupiedStore.snapshot()).filter(([path]) => path.startsWith(`${model}/`))));
    const before = onlyThisTable.snapshot();
    expect(Object.keys(before).length).toBeGreaterThan(0);

    const target = createFileStorage(onlyThisTable);
    await expect(target.$transaction(tx => copyCmsContent(source.storage, tx))).rejects.toMatchObject({
      code: 'CMS_368',
      description: expect.stringContaining('already holds CMS content'),
      context: { model },
    });
    expect(onlyThisTable.snapshot()).toEqual(before);
  });

  it('leaves the destination empty when the copy fails partway inside a transaction', async () => {
    const source = await seededSite();
    const targetStore = memoryFileStore();
    const target = createFileStorage(targetStore);
    const attempt = target.$transaction(tx => {
      const failingLate = { ...tx, cmsViewSlot: { ...tx.cmsViewSlot, create: () => Promise.reject(new Error('connection lost')) } };
      return copyCmsContent(source.storage, failingLate);
    });
    await expect(attempt).rejects.toThrow('connection lost');
    expect(targetStore.snapshot()).toEqual({});
  });

  it('hands the destination no empty columns, so a client that refuses a bare null is never given one', async () => {
    const source = await seededSite();
    const seen: unknown[] = [];
    const recording = createFileStorage(memoryFileStore());
    await recording.$transaction(tx => {
      const spy = Object.fromEntries(
        CMS_STORAGE_MODELS.map(model => {
          const table = tx[model] as unknown as Record<string, (args: Record<string, unknown>) => Promise<unknown>>;
          const wrap = (operation: string) => (args: Record<string, unknown>) => {
            seen.push(args.data ?? args.create);
            return table[operation](args);
          };
          return [model, { ...table, create: wrap('create'), createMany: wrap('createMany'), upsert: wrap('upsert') }];
        }),
      );
      return copyCmsContent(source.storage, spy as unknown as typeof tx);
    });
    const rows = seen.flat() as Array<Record<string, unknown>>;
    expect(rows.length).toBeGreaterThan(30);
    for (const row of rows) expect(Object.values(row)).not.toContain(null);
  });
});
