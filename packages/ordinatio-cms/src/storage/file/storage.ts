// CMS storage with no database: every row is one JSON file, in a folder
// named after its table. Rows hold exactly the columns the database tables
// do, so content can move to Postgres later without being rewritten.
//
// Each operation reads the files afresh, so an edit made by hand or by a
// pull from version control shows up on the next call. One process should
// own the writing: two processes writing the same folder are not guarded
// against each other.

import { CMS_STORAGE_MODELS, CMS_STORAGE_OPERATIONS, type CmsStorageModel, type CmsStorageOperation } from '../manifest';
import { CMS_STORAGE_ERROR_CODES, type CmsStorage, type CmsStorageTables } from '../types';
import { CmsStorageFailure, unsupported } from './failures';
import { Gate } from './gate';
import { OPERATIONS, WRITES, tableFor } from './operations';
import { relatedModels } from './schema';
import type { CmsFileStore } from './store';
import { WorkingSet } from './working-set';

export interface FileStorageOptions {
  /** The clock used for createdAt and updatedAt. */
  now?: () => Date;
  /** How long a write waits for another write or transaction to finish before giving up. */
  lockWaitMs?: number;
}

type Call = (model: CmsStorageModel, operation: CmsStorageOperation, args: Record<string, unknown>) => Promise<unknown>;

function buildTables(call: Call): CmsStorageTables {
  const tables: Record<string, Record<string, unknown>> = {};
  for (const model of CMS_STORAGE_MODELS) {
    tables[model] = {};
    for (const operation of CMS_STORAGE_OPERATIONS[model]) {
      tables[model][operation] = (args?: Record<string, unknown>) => call(model, operation, args ?? {});
    }
  }
  return tables as unknown as CmsStorageTables;
}

/**
 * Keep CMS content in files. `store` says where the files live:
 * folderFileStore() for a folder on disk, memoryFileStore() for memory.
 */
export function createFileStorage(store: CmsFileStore, options: FileStorageOptions = {}): CmsStorage {
  const now = options.now ?? (() => new Date());
  const gate = new Gate(options.lockWaitMs ?? 5000);

  const direct: Call = (model, operation, args) => {
    const run = async (): Promise<unknown> => {
      const set = new WorkingSet(store);
      await set.load(relatedModels(model));
      const result = OPERATIONS[operation](set, tableFor(model), args, now());
      if (WRITES.has(operation)) await gate.write(() => set.flush());
      return result;
    };
    return WRITES.has(operation) ? gate.exclusive(run) : gate.read(run);
  };

  return {
    ...buildTables(direct),

    $transaction<T>(run: (tx: CmsStorageTables) => Promise<T>): Promise<T> {
      return gate.exclusive(async () => {
        const set = new WorkingSet(store);
        await set.load(CMS_STORAGE_MODELS);
        let open = true;
        let failure: { error: unknown } | undefined;

        const tx = buildTables(async (model, operation, args) => {
          if (!open) throw unsupported(model, 'a transaction handle used after its transaction ended');
          if (failure) throw failure.error;
          const undo = set.checkpoint();
          try {
            return OPERATIONS[operation](set, tableFor(model), args, now());
          } catch (error) {
            // A duplicate or a missing parent ends the transaction: later
            // statements fail and nothing is kept. A statement that found
            // no row, or was refused, fails alone; its partial work is
            // undone and the transaction carries on.
            if (error instanceof CmsStorageFailure && error.code !== CMS_STORAGE_ERROR_CODES.recordNotFound) failure = { error };
            else undo();
            throw error;
          }
        });

        try {
          const result = await run(tx);
          // Closed before anything is written: a statement still running
          // after the callback returned must not slip into a save that is
          // already under way.
          open = false;
          if (failure) throw failure.error;
          await gate.write(() => set.flush());
          return result;
        } finally {
          open = false;
        }
      });
    },
  };
}
