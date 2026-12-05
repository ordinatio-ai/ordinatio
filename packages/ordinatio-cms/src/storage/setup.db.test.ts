// Runs the setup SQL against a real, empty Postgres database. Needs the
// Postgres command-line tools and permission to create a database, so it
// only runs when asked for:
//   CMS_SETUP_DB_TEST=1 pnpm vitest run src/storage/setup.db.test.ts

import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CMS_TABLE_NAMES, setupCmsTables } from './setup';
import { runCli } from './setup-cli';

const enabled = process.env.CMS_SETUP_DB_TEST?.trim() === '1';
const database = `cms_setup_test_${process.pid}_${Date.now()}`;

/** Feeds a script to one psql session, exactly as the README tells a host to. */
function psqlScript(script: string): void {
  execFileSync('psql', ['-v', 'ON_ERROR_STOP=1', '-q', database], { input: script, stdio: ['pipe', 'pipe', 'pipe'] });
}

function query(sql: string): string {
  return execFileSync('psql', ['-v', 'ON_ERROR_STOP=1', '-q', '-At', '-c', sql, database], { encoding: 'utf8' }).trim();
}

function printedScript(args: string[]): string {
  const out: string[] = [];
  const code = runCli(['setup-sql', ...args], { out: line => out.push(line), err: line => out.push(`ERR ${line}`) });
  expect(code).toBe(0);
  return `${out.join('\n')}\n`;
}

const tablesBySchema = (): string =>
  query("select s || '=' || c from (select table_schema s, count(*) c from information_schema.tables where table_name like 'Cms%' group by 1) t order by 1");
const enumsBySchema = (): string =>
  query("select s || '=' || c from (select n.nspname s, count(*) c from pg_type t join pg_namespace n on n.oid = t.typnamespace where t.typtype = 'e' and t.typname like 'Cms%' group by 1) e order by 1");

describe.skipIf(!enabled)('CMS setup against a real Postgres database', () => {
  beforeAll(() => {
    execFileSync('createdb', [database]);
    // A database whose own default is NOT public: setup must still put the
    // tables in the schema it was told, not wherever the connection points.
    query('create schema elsewhere');
    query('create schema tenant_a');
    query(`alter database "${database}" set search_path = elsewhere`);
  });

  afterAll(() => {
    execFileSync('dropdb', ['--if-exists', database]);
  });

  it('the printed script puts exactly the CMS tables and enum types in public by default', () => {
    expect(tablesBySchema()).toBe('');

    psqlScript(printedScript([]));

    expect(tablesBySchema()).toBe(`public=${CMS_TABLE_NAMES.length}`);
    expect(enumsBySchema()).toBe('public=3');
    const tables = query("select table_name from information_schema.tables where table_schema = 'public' order by 1").split('\n');
    expect(tables).toEqual([...CMS_TABLE_NAMES].sort());
  });

  it('can be run again without error and without touching existing rows', () => {
    query(`insert into public."CmsTemplateCollection" (id, slug, name, "organizationId", "updatedAt") values ('keep', 's', 'n', 'org', now())`);
    const columnsBefore = query("select count(*) from information_schema.columns where table_schema = 'public'");

    psqlScript(printedScript([]));

    expect(query('select id from public."CmsTemplateCollection"')).toBe('keep');
    expect(query("select count(*) from information_schema.columns where table_schema = 'public'")).toBe(columnsBefore);
  });

  it('the printed script for --schema puts everything in that schema', () => {
    psqlScript(printedScript(['--schema', 'tenant_a']));

    expect(tablesBySchema()).toBe(`public=${CMS_TABLE_NAMES.length}\ntenant_a=${CMS_TABLE_NAMES.length}`);
    expect(enumsBySchema()).toBe('public=3\ntenant_a=3');
  });

  it('setupCmsTables, run in one transaction, puts the tables in the schema it is given', async () => {
    query('create schema from_code');
    const statements: string[] = [];
    const result = await setupCmsTables(async sql => {
      statements.push(sql);
    }, { schema: 'from_code' });

    const inOneTransaction = ['BEGIN;', ...statements.map(statement => (statement.endsWith(';') ? statement : `${statement};`)), 'COMMIT;'];
    psqlScript(`${inOneTransaction.join('\n')}\n`);

    expect(result.schema).toBe('from_code');
    expect(query("select count(*) from information_schema.tables where table_schema = 'from_code'")).toBe(String(CMS_TABLE_NAMES.length));
    expect(query("select count(*) from information_schema.tables where table_schema = 'elsewhere'")).toBe('0');
  });

  it('leaves the connection\'s own schema setting as it found it', () => {
    const after = execFileSync('psql', ['-v', 'ON_ERROR_STOP=1', '-q', '-At', database], {
      encoding: 'utf8',
      input: `${printedScript(['--schema', 'tenant_a'])}show search_path;\n`,
    });

    expect(after.trim().split('\n').pop()).toBe('elsewhere');
  });

  it('a schema that does not exist fails and leaves nothing behind', () => {
    expect(() => psqlScript(printedScript(['--schema', 'not_there']))).toThrow(/no schema has been selected to create in/);
    expect(query("select count(*) from information_schema.tables where table_schema = 'not_there'")).toBe('0');
  });

  it('enforces the uniqueness rule the engine relies on for version numbers', () => {
    query(`insert into public."CmsArtifact" (id, "contentType", title, slug, "organizationId", "updatedAt") values ('a1', 'ARTICLE', 't', 's', 'org', now())`);
    query(`insert into public."CmsArtifactVersion" (id, "artifactId", version) values ('v1', 'a1', 1)`);

    expect(() => query(`insert into public."CmsArtifactVersion" (id, "artifactId", version) values ('v2', 'a1', 1)`)).toThrow(/duplicate key/);
  });
});
