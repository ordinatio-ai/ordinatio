// Moves all CMS content from one storage to another: files to Postgres when
// a site outgrows files, or the other way to take a copy. It uses only the
// storage contract, so it works between any two adapters.

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../errors';
import type { CmsStorageModel } from './manifest';
import type { CmsRow, CmsStorageTables } from './types';

// Parents before the rows that point at them. Each table is written with an
// operation the contract offers on it; the two upsert tables are keyed by
// the unique pair the CMS itself looks them up by.
const COPY_PLAN: ReadonlyArray<{ model: CmsStorageModel; write: 'create' | 'createMany' | readonly string[] }> = [
  { model: 'cmsSchemaType', write: 'create' },
  { model: 'cmsArtifact', write: 'create' },
  { model: 'cmsArtifactVersion', write: 'create' },
  { model: 'cmsDependency', write: 'createMany' },
  { model: 'cmsVerificationEvent', write: 'create' },
  { model: 'cmsAsset', write: 'create' },
  { model: 'cmsSectionPreset', write: 'create' },
  { model: 'cmsSectionPresetVersion', write: 'create' },
  { model: 'cmsView', write: 'create' },
  { model: 'cmsViewSlot', write: 'create' },
  { model: 'cmsCustomTemplate', write: 'create' },
  { model: 'cmsPageTemplate', write: 'create' },
  { model: 'cmsGlobalSection', write: ['key', 'organizationId'] },
  { model: 'cmsPublisherPost', write: ['contentItemId', 'organizationId'] },
];

type AnyTable = {
  findMany: (args?: Record<string, unknown>) => Promise<CmsRow[]>;
  create?: (args: Record<string, unknown>) => Promise<unknown>;
  createMany?: (args: Record<string, unknown>) => Promise<unknown>;
  upsert?: (args: Record<string, unknown>) => Promise<unknown>;
};

// An empty column is left out rather than written as null: every adapter
// stores a missing optional column as empty, and a database client may
// refuse a bare null for a JSON column.
function withoutEmpty(row: CmsRow): CmsRow {
  return Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null && value !== undefined));
}

/**
 * Copy every row of every CMS table from `from` into `to`, keeping ids and
 * timestamps. The destination must hold no CMS content (CMS_368).
 *
 * Run it inside one transaction on the destination so a failure leaves the
 * destination empty rather than half filled:
 *
 *   await target.$transaction(tx => copyCmsContent(source, tx));
 *
 * Rows are written one at a time, so on a database the transaction needs a
 * time limit to match the size of the site; a client's default of a few
 * seconds covers only a few hundred rows.
 *
 * Returns how many rows were copied per table.
 */
export async function copyCmsContent(from: CmsStorageTables, to: CmsStorageTables): Promise<Record<string, number>> {
  const source = from as unknown as Record<CmsStorageModel, AnyTable>;
  const target = to as unknown as Record<CmsStorageModel, AnyTable>;

  for (const { model } of COPY_PLAN) {
    const existing = await target[model].findMany({ take: 1 });
    if (existing.length > 0) throw new ModuleError(cmsError('CMS_368', { model }));
  }

  const copied: Record<string, number> = {};
  for (const { model, write } of COPY_PLAN) {
    const rows = (await source[model].findMany()).map(withoutEmpty);
    const table = target[model];
    if (write === 'createMany') {
      if (rows.length > 0) await table.createMany!({ data: rows });
    } else {
      for (const row of rows) {
        if (write === 'create') {
          await table.create!({ data: row });
        } else {
          const key = Object.fromEntries(write.map(column => [column, row[column]]));
          // The destination was checked to be empty, so this always creates.
          await table.upsert!({ where: { [write.join('_')]: key }, create: row, update: {} });
        }
      }
    }
    copied[model] = rows.length;
  }
  return copied;
}
