// Postgres storage is the host's own Prisma client, used as-is. Wrapping it
// would put a second implementation of every query between the engine and
// the database; checking it once and handing it back keeps behaviour exactly
// what the host's client does, transactions included.

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../errors';
import { CMS_STORAGE_MODELS, CMS_STORAGE_OPERATIONS } from './manifest';
import type { CmsStorage } from './types';

/**
 * Every `table.operation` the CMS needs that `client` does not provide.
 * Empty means the client can serve as CMS storage.
 */
export function findMissingStorageOperations(client: unknown): string[] {
  const missing: string[] = [];
  const record = (typeof client === 'object' && client !== null ? client : {}) as Record<string, unknown>;
  for (const model of CMS_STORAGE_MODELS) {
    const table = record[model];
    for (const operation of CMS_STORAGE_OPERATIONS[model]) {
      const fn = typeof table === 'object' && table !== null ? (table as Record<string, unknown>)[operation] : undefined;
      if (typeof fn !== 'function') {
        missing.push(`${model}.${operation}`);
      }
    }
  }
  if (typeof record.$transaction !== 'function') {
    missing.push('$transaction');
  }
  return missing;
}

/**
 * Use a Prisma client as CMS storage. Call once at start-up: it refuses a
 * client that was generated without the CMS models (CMS_360), so a project
 * that has not added them to its schema finds out immediately. It inspects
 * the client only and runs no query, so it cannot tell whether the tables
 * exist in the database; a project that added the models but never ran
 * setup will see the database's own error on its first CMS query.
 */
export function createPostgresStorage(client: unknown): CmsStorage {
  const missing = findMissingStorageOperations(client);
  if (missing.length > 0) {
    throw new ModuleError(cmsError('CMS_360', { missing }));
  }
  return client as CmsStorage;
}
