// Creating the CMS tables in a project's database. The statements only ever
// add what is missing and never drop, rename or change a column or a row. On
// a table that already exists, the one thing setup can do is add an index or
// a link to another table that it lacks, and the database refuses that if
// existing rows would break it.

import { ModuleError } from '@ordinatio/errors';
import { cmsError } from '../errors';
import { CMS_SETUP_STATEMENTS } from './setup-sql';

/** Runs one SQL statement against the target database. */
export type SqlExecutor = (sql: string) => Promise<unknown>;

/** The tables setup creates, in creation order. */
export const CMS_TABLE_NAMES: readonly string[] = CMS_SETUP_STATEMENTS.flatMap(statement => {
  const match = /^CREATE TABLE IF NOT EXISTS "([^"]+)"/.exec(statement);
  return match ? [match[1]] : [];
});

const PLAIN_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Whether `schema` is a plain identifier, the only form written into SQL. */
export function isSchemaName(schema: unknown): schema is string {
  return typeof schema === 'string' && PLAIN_IDENTIFIER.test(schema);
}

/** The schema name, checked (CMS_362 if it is not a plain identifier). */
export function assertSchemaName(schema: unknown): string {
  if (!isSchemaName(schema)) {
    throw new ModuleError(cmsError('CMS_362', { schema: typeof schema === 'string' ? schema.slice(0, 80) : typeof schema }));
  }
  return schema;
}

/**
 * Create every missing CMS table, index, link and enum type in `schema`.
 *
 * The schema is required and never guessed: a database connection, a URL and
 * a host's database client can each point at a different one, and tables in
 * a schema the host's client does not read look exactly like no tables.
 * Pass the schema your client reads (for Prisma, `public` unless you
 * configured another).
 *
 * `execute` must run every statement on one connection inside one
 * transaction, because the schema is chosen with `SET LOCAL`, which lasts
 * only for the transaction it runs in. Give the transaction room: the
 * statements run one at a time, and a default five-second limit is not
 * enough over a slow link to a remote database.
 *
 *   await prisma.$transaction(
 *     tx => setupCmsTables(sql => tx.$executeRawUnsafe(sql), { schema: 'public' }),
 *     { timeout: 60_000, maxWait: 10_000 },
 *   );
 *
 * Every statement is safe to repeat, so re-running after a failure is
 * always correct.
 */
export async function setupCmsTables(
  execute: SqlExecutor,
  options: { schema: string },
): Promise<{ statements: number; tables: readonly string[]; schema: string }> {
  const schema = assertSchemaName(options?.schema);
  const statements = [schemaStatement(schema), ...CMS_SETUP_STATEMENTS];
  let done = 0;
  for (const statement of statements) {
    try {
      await execute(statement);
    } catch (error) {
      throw new ModuleError(
        cmsError('CMS_361', {
          statementIndex: done,
          statement: statement.slice(0, 200),
          error: error instanceof Error ? error.message : String(error),
        }),
      );
    }
    done += 1;
  }
  return { statements: done, tables: CMS_TABLE_NAMES, schema };
}

/**
 * The statement that points the rest of a transaction at `schema`. It is
 * `SET LOCAL` on purpose: the setting ends with the transaction, so a
 * connection handed back to a pool does not keep it.
 */
export function schemaStatement(schema: string): string {
  return `SET LOCAL search_path TO "${assertSchemaName(schema)}"`;
}
