// The rows one operation (or one transaction) works on: read from the files
// when it starts, changed in memory, and written back only if the whole
// operation succeeds. That is what makes a failed write leave nothing behind.

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../../errors';
import { CMS_STORAGE_MODELS, type CmsStorageModel } from '../manifest';
import { unreadableFile } from './failures';
import { isSafeId, parseRow, serializeRow, type Row } from './rows';
import { CMS_TABLES } from './schema';
import type { CmsFileStore } from './store';
import type { RowSource } from './where';

const ROW_FILE = /^(.+)\.json$/;

interface LoadedFile {
  /** The file exactly as it was read, for putting it back if a write fails. */
  raw: string;
  /** The same row as this adapter would write it, so a file a person formatted differently is not rewritten for nothing. */
  canonical: string;
}

function timeOf(value: unknown): number {
  return value instanceof Date ? value.getTime() : 0;
}

export class WorkingSet implements RowSource {
  private readonly tables = new Map<CmsStorageModel, Map<string, Row>>();
  private readonly loaded = new Map<CmsStorageModel, Map<string, LoadedFile>>();
  private readonly ordered = new Map<CmsStorageModel, Row[]>();
  // Per table and unique key: which row holds each value. Built on first
  // use and kept up to date, so checking a write for a duplicate does not
  // mean looking at every row.
  private readonly holders = new Map<CmsStorageModel, Map<string, Map<string, string>>>();
  // While a checkpoint is open: what each changed row was before, so the
  // change can be taken back without having copied every table first.
  private journal: Array<{ model: CmsStorageModel; id: string; previous: Row | undefined }> | null = null;

  constructor(private readonly store: CmsFileStore) {}

  async load(models: readonly CmsStorageModel[]): Promise<void> {
    await Promise.all(
      models.map(async model => {
        const table = CMS_TABLES[model];
        const rows = new Map<string, Row>();
        const files = new Map<string, LoadedFile>();
        const names = (await this.store.list(model)).filter(name => !name.startsWith('.') && ROW_FILE.test(name));
        await Promise.all(
          names.map(async name => {
            const id = ROW_FILE.exec(name)![1];
            const path = `${model}/${name}`;
            if (!isSafeId(id)) throw unreadableFile(path, 'the file name is not a usable id');
            const raw = await this.store.read(model, name);
            // Listed a moment ago and gone now: another writer removed it.
            if (raw === null) return;
            const row = parseRow(table, raw, path, id);
            rows.set(id, row);
            files.set(id, { raw, canonical: serializeRow(table, row) });
          }),
        );
        this.tables.set(model, rows);
        this.loaded.set(model, files);
        this.ordered.delete(model);
        this.holders.delete(model);
      }),
    );
  }

  private table(model: CmsStorageModel): Map<string, Row> {
    const rows = this.tables.get(model);
    if (!rows) throw new Error(`CMS file storage: ${model} was not loaded for this operation`);
    return rows;
  }

  /** Oldest first, so results with no orderBy come back in a stable order. */
  rows(model: CmsStorageModel): Row[] {
    let ordered = this.ordered.get(model);
    if (!ordered) {
      ordered = [...this.table(model).values()].sort(
        (a, b) => timeOf(a.createdAt) - timeOf(b.createdAt) || ((a.id as string) < (b.id as string) ? -1 : 1),
      );
      this.ordered.set(model, ordered);
    }
    return ordered;
  }

  /** Every row in no particular order: for checks that look at all rows and would otherwise pay for a sort on each write. */
  all(model: CmsStorageModel): Iterable<Row> {
    return this.table(model).values();
  }

  // An empty part means the key cannot collide, as in the database.
  private static keyOf(columns: string[], row: Row): string | null {
    const values = columns.map(column => row[column]);
    return values.some(value => value === null || value === undefined) ? null : JSON.stringify(values);
  }

  private index(model: CmsStorageModel): Map<string, Map<string, string>> {
    let index = this.holders.get(model);
    if (!index) {
      index = new Map(CMS_TABLES[model].uniques.map(columns => [columns.join(), new Map<string, string>()]));
      this.holders.set(model, index);
      for (const row of this.table(model).values()) this.track(model, row, true);
    }
    return index;
  }

  private track(model: CmsStorageModel, row: Row, held: boolean): void {
    const index = this.holders.get(model);
    if (!index) return;
    for (const columns of CMS_TABLES[model].uniques) {
      const key = WorkingSet.keyOf(columns, row);
      if (key === null) continue;
      const holders = index.get(columns.join())!;
      if (held) holders.set(key, row.id as string);
      else if (holders.get(key) === row.id) holders.delete(key);
    }
  }

  /** The id of another row already holding `row`'s value for the unique key `columns`, if there is one. */
  holderOf(model: CmsStorageModel, columns: string[], row: Row): string | undefined {
    const key = WorkingSet.keyOf(columns, row);
    if (key === null) return undefined;
    const holder = this.index(model).get(columns.join())!.get(key);
    return holder === row.id ? undefined : holder;
  }

  get(model: CmsStorageModel, id: unknown): Row | undefined {
    return typeof id === 'string' ? this.table(model).get(id) : undefined;
  }

  put(model: CmsStorageModel, row: Row): void {
    const rows = this.table(model);
    const previous = rows.get(row.id as string);
    this.journal?.push({ model, id: row.id as string, previous });
    if (previous) this.track(model, previous, false);
    rows.set(row.id as string, row);
    this.track(model, row, true);
    this.ordered.delete(model);
  }

  remove(model: CmsStorageModel, id: string): void {
    const rows = this.table(model);
    const previous = rows.get(id);
    this.journal?.push({ model, id, previous });
    if (previous) this.track(model, previous, false);
    rows.delete(id);
    this.ordered.delete(model);
  }

  /**
   * Mark the rows as they are now and return the way back to this point,
   * for when the next operation fails halfway. One checkpoint is open at a
   * time; taking another replaces it.
   */
  checkpoint(): () => void {
    const journal: NonNullable<WorkingSet['journal']> = [];
    this.journal = journal;
    return () => {
      for (const { model, id, previous } of journal.reverse()) {
        const rows = this.table(model);
        if (previous) rows.set(id, previous);
        else rows.delete(id);
      }
      if (this.journal === journal) this.journal = null;
      this.ordered.clear();
      this.holders.clear();
    };
  }

  /**
   * Write every changed row and delete every removed one. If a write fails
   * partway, the files already touched are put back as they were; the
   * error names any file that could not be.
   */
  async flush(): Promise<void> {
    const undo: Array<{ path: string; run: () => Promise<void> }> = [];
    try {
      // A fixed table order, so the same change always touches files in the
      // same sequence whatever order the tables finished loading in.
      for (const model of CMS_STORAGE_MODELS) {
        const rows = this.tables.get(model);
        if (!rows) continue;
        const table = CMS_TABLES[model];
        const before = this.loaded.get(model)!;
        for (const [id, row] of rows) {
          const text = serializeRow(table, row);
          const previous = before.get(id);
          if (previous?.canonical === text) continue;
          await this.store.write(model, `${id}.json`, text);
          undo.push({
            path: `${model}/${id}.json`,
            run: () => (previous ? this.store.write(model, `${id}.json`, previous.raw) : this.store.remove(model, `${id}.json`)),
          });
        }
        for (const [id, previous] of before) {
          if (rows.has(id)) continue;
          await this.store.remove(model, `${id}.json`);
          undo.push({ path: `${model}/${id}.json`, run: () => this.store.write(model, `${id}.json`, previous.raw) });
        }
      }
    } catch (error) {
      const notRestored: Array<{ path: string; error: string }> = [];
      for (const step of undo.reverse()) {
        try {
          await step.run();
        } catch (restoreError) {
          notRestored.push({ path: step.path, error: restoreError instanceof Error ? restoreError.message : String(restoreError) });
        }
      }
      throw new ModuleError(
        cmsError('CMS_366', {
          error: error instanceof Error ? error.message : String(error),
          filesChangedBeforeFailure: undo.length,
          notRestored,
        }),
      );
    }
  }
}
