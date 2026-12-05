// Reads which columns a unique-violation failure is about. The engine needs
// this to tell a version-number collision (retry) from a name collision
// (report to the caller), and database clients do not agree on where they
// put it.

import { CMS_STORAGE_ERROR_CODES } from './types';

type Meta = {
  target?: unknown;
  driverAdapterError?: { cause?: { constraint?: { fields?: unknown; index?: unknown } } };
};

const unquoted = (name: string) => name.replace(/^"(.*)"$/, '$1');

/**
 * The columns of the unique key a failure reports, or null when the failure
 * is not a unique violation or does not say. Understands the three shapes
 * in use: a list of columns, the fields a driver adapter reports (which may
 * be quoted), and a constraint name such as `Table_presetId_version_key`
 * (from `meta.target`, or from `constraint.index` on newer Prisma), which is
 * returned split at its underscores.
 */
export function uniqueViolationColumns(error: unknown): string[] | null {
  const failure = error as { code?: unknown; meta?: Meta } | null;
  if (failure?.code !== CMS_STORAGE_ERROR_CODES.uniqueViolation) return null;
  const strings = (value: unknown): string[] | null =>
    Array.isArray(value) && value.every(item => typeof item === 'string') ? (value as string[]).map(unquoted) : null;
  const target = failure.meta?.target;
  if (typeof target === 'string') return target.split('_');
  const constraint = failure.meta?.driverAdapterError?.cause?.constraint;
  const columns = strings(target) ?? strings(constraint?.fields);
  if (columns) return columns;
  return typeof constraint?.index === 'string' ? constraint.index.split('_') : null;
}
