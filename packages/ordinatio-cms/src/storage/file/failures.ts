// The ways a file-storage call fails. Two kinds: the coded failures the
// engine already reacts to (the same codes the database reports), and
// refusals that mean the caller or a content file needs fixing.

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../../errors';
import { CMS_STORAGE_ERROR_CODES } from '../types';

/** A failure carrying a database-style `code`, so engine code written against the database reads it unchanged. */
export class CmsStorageFailure extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly meta: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'CmsStorageFailure';
  }
}

export function uniqueViolation(model: string, columns: string[]): CmsStorageFailure {
  return new CmsStorageFailure(
    CMS_STORAGE_ERROR_CODES.uniqueViolation,
    `Unique constraint failed on ${model} (${columns.join(', ')})`,
    { modelName: model, target: columns },
  );
}

export function recordNotFound(model: string): CmsStorageFailure {
  return new CmsStorageFailure(CMS_STORAGE_ERROR_CODES.recordNotFound, `No ${model} record matched`, {
    modelName: model,
  });
}

export function missingParent(model: string, column: string): CmsStorageFailure {
  return new CmsStorageFailure('P2003', `${model}.${column} points at a record that does not exist`, {
    modelName: model,
    field_name: column,
  });
}

/** The query used something file storage does not implement. Never answered with a guess. */
export function unsupported(model: string, what: string): ModuleError {
  return new ModuleError(cmsError('CMS_363', { model, what }));
}

/** A value cannot be stored in the column it was given for. */
export function refusedValue(model: string, column: string, reason: string): ModuleError {
  return new ModuleError(cmsError('CMS_364', { model, column, reason }));
}

/** A content file cannot be read as a row of its table. */
export function unreadableFile(path: string, reason: string): ModuleError {
  return new ModuleError(cmsError('CMS_365', { path, reason }));
}

// no-test-ok — constructors only.
