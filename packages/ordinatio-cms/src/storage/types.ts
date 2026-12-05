// The one contract between the CMS and wherever its content is kept. Every
// read and write in the engine goes through a CmsStorage, so a host can keep
// content in Postgres or in files without the engine knowing which.
//
// The shape follows the query style the engine was written against (a table
// object per model, with find/create/update methods taking a single args
// object). Keeping that shape means the Postgres adapter is the host's own
// database client, unchanged, rather than a translation layer that could
// drift from it.

import type { CMS_STORAGE_OPERATIONS, CmsStorageModel } from './manifest';

/** A stored record. Columns are read by name; callers narrow what they need. */
export type CmsRow = Record<string, unknown>;

/** The single argument every operation takes: where / data / orderBy / take and so on. */
export type CmsStorageArgs = Record<string, unknown>;

// Each method is generic in its result so a caller that knows the columns it
// selected can say so, without the contract listing every table's columns.
interface CmsStorageOperations {
  findFirst<T = CmsRow>(args: CmsStorageArgs): Promise<T | null>;
  findUnique<T = CmsRow>(args: CmsStorageArgs): Promise<T | null>;
  findMany<T = CmsRow>(args?: CmsStorageArgs): Promise<T[]>;
  count(args?: CmsStorageArgs): Promise<number>;
  groupBy<T = CmsRow>(args: CmsStorageArgs): Promise<T[]>;
  create<T = CmsRow>(args: CmsStorageArgs): Promise<T>;
  createMany(args: CmsStorageArgs): Promise<{ count: number }>;
  update<T = CmsRow>(args: CmsStorageArgs): Promise<T>;
  updateMany(args: CmsStorageArgs): Promise<{ count: number }>;
  upsert<T = CmsRow>(args: CmsStorageArgs): Promise<T>;
  delete<T = CmsRow>(args: CmsStorageArgs): Promise<T>;
  deleteMany(args?: CmsStorageArgs): Promise<{ count: number }>;
}

/** The tables, each offering exactly the operations the CMS uses on it. */
export type CmsStorageTables = {
  [Model in CmsStorageModel]: Pick<CmsStorageOperations, (typeof CMS_STORAGE_OPERATIONS)[Model][number]>;
};

export interface CmsStorage extends CmsStorageTables {
  /**
   * Run several operations as one unit: all of them take effect or none do.
   * The callback receives the tables only; transactions do not nest.
   */
  $transaction<T>(run: (tx: CmsStorageTables) => Promise<T>): Promise<T>;
}

/**
 * Failures an adapter must report by `code`, because the engine reacts to
 * them: it retries a version-number collision and turns a missing row into a
 * "not found" answer. A unique violation must also name the columns that
 * collided, where uniqueViolationColumns() can read them.
 */
export const CMS_STORAGE_ERROR_CODES = {
  /** A write would break a uniqueness rule. */
  uniqueViolation: 'P2002',
  /** The row an update or delete targeted does not exist. */
  recordNotFound: 'P2025',
} as const;

// no-test-ok — types plus two constants.
