import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CMS_STORAGE_MODELS } from './manifest';
import { assertSchemaName, CMS_TABLE_NAMES, isSchemaName, schemaStatement, setupCmsTables } from './setup';
import { CMS_SETUP_FRAGMENT_SHA256, CMS_SETUP_STATEMENTS } from './setup-sql';

const PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FRAGMENT = readFileSync(join(PACKAGE_ROOT, 'prisma', 'cms.prisma'), 'utf8');

function withoutComments(text: string): string {
  return text
    .split('\n')
    .filter(line => !line.trim().startsWith('//'))
    .map(line => line.replace(/\s+\/\/.*$/, '').trimEnd())
    .join('\n');
}

function blocks(schema: string, kind: 'model' | 'enum'): Map<string, string> {
  const found = new Map<string, string>();
  const pattern = new RegExp(`^${kind} (Cms\\w+) \\{[\\s\\S]*?^\\}`, 'gm');
  for (const match of schema.matchAll(pattern)) {
    found.set(match[1], withoutComments(match[0]));
  }
  return found;
}

function columnNames(modelBlock: string, models: Map<string, string>): string[] {
  return modelBlock
    .split('\n')
    .slice(1, -1)
    .map(line => line.trim().split(/\s+/))
    .filter(parts => parts.length >= 2 && !parts[0].startsWith('@@'))
    .filter(parts => !models.has(parts[1].replace(/[\[\]?]/g, '')))
    .map(parts => parts[0]);
}

describe('CMS setup statements', () => {
  const models = blocks(FRAGMENT, 'model');

  // Table and column names alone would not notice a changed index, default or
  // enum value, so the generated statements carry the hash of the fragment
  // they came from. A mismatch means: run scripts/generate-setup-sql.mjs.
  it('were generated from the schema fragment as it is now', () => {
    expect(createHash('sha256').update(FRAGMENT, 'utf8').digest('hex')).toBe(CMS_SETUP_FRAGMENT_SHA256);
  });

  it('create exactly the tables the schema fragment declares', () => {
    expect(models.size).toBe(15);
    expect([...CMS_TABLE_NAMES].sort()).toEqual([...models.keys()].sort());
  });

  it('create a table for every model the storage contract uses', () => {
    const tables = new Set(CMS_TABLE_NAMES.map(name => name[0].toLowerCase() + name.slice(1)));
    expect(CMS_STORAGE_MODELS.filter(model => !tables.has(model))).toEqual([]);
  });

  it('give each table every column its model declares', () => {
    const missing: string[] = [];
    for (const [name, block] of models) {
      const create = CMS_SETUP_STATEMENTS.find(statement => statement.startsWith(`CREATE TABLE IF NOT EXISTS "${name}"`));
      for (const column of columnNames(block, models)) {
        if (!create?.includes(`"${column}" `)) missing.push(`${name}.${column}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('are all safe to repeat, and none drops, renames, or changes a column or a row', () => {
    const repeatable = /^(CREATE TABLE IF NOT EXISTS |CREATE (UNIQUE )?INDEX IF NOT EXISTS |DO \$cms\$ BEGIN\n {2}(CREATE TYPE |ALTER TABLE "[^"]+" ADD CONSTRAINT )[\s\S]*\nEXCEPTION WHEN duplicate_object THEN NULL;\nEND \$cms\$;$)/;
    expect(CMS_SETUP_STATEMENTS.filter(statement => !repeatable.test(statement))).toEqual([]);
    // Adding a missing index or foreign key to an existing table is allowed;
    // "ON DELETE CASCADE" inside one is a rule, not a deletion.
    expect(CMS_SETUP_STATEMENTS.filter(statement => /\b(DROP|TRUNCATE|RENAME|ALTER COLUMN|ADD COLUMN|UPDATE|INSERT)\b|\bDELETE FROM\b/i.test(statement.replace(/ON UPDATE CASCADE/g, ''))).length).toBe(0);
  });

  it('name no schema themselves; the caller chooses it', () => {
    expect(CMS_SETUP_STATEMENTS.filter(statement => /"public"|CREATE SCHEMA/.test(statement))).toEqual([]);
  });

  it('match the shipped sql/setup.sql file statement for statement', () => {
    const file = readFileSync(join(PACKAGE_ROOT, 'sql', 'setup.sql'), 'utf8');
    const body = file
      .split('\n')
      .filter(line => !line.startsWith('--'))
      .join('\n')
      .trim();
    expect(body).toBe(CMS_SETUP_STATEMENTS.join('\n\n'));
  });
});

describe('schema fragment', () => {
  const hostSchemaPath = join(PACKAGE_ROOT, '..', 'database', 'prisma', 'schema.prisma');

  // Inside the monorepo the fragment must not drift from the schema the live
  // site runs on. Outside it (an installed package) there is nothing to compare.
  it.skipIf(!existsSync(hostSchemaPath))('is identical to the CMS models and enums in the host schema', () => {
    const host = readFileSync(hostSchemaPath, 'utf8');
    expect(blocks(FRAGMENT, 'model')).toEqual(blocks(host, 'model'));
    expect(blocks(FRAGMENT, 'enum')).toEqual(blocks(host, 'enum'));
  });
});

describe('setupCmsTables', () => {
  it('chooses the schema for the transaction first, then runs every statement once, in order', async () => {
    const seen: string[] = [];

    const result = await setupCmsTables(async sql => {
      seen.push(sql);
    }, { schema: 'tenant_a' });

    expect(seen).toEqual(['SET LOCAL search_path TO "tenant_a"', ...CMS_SETUP_STATEMENTS]);
    expect(result).toEqual({ statements: CMS_SETUP_STATEMENTS.length + 1, tables: CMS_TABLE_NAMES, schema: 'tenant_a' });
  });

  it.each([
    ['a missing options object', undefined],
    ['a missing schema', {}],
    ['an empty schema', { schema: '' }],
    ['a schema that would break out of its quotes', { schema: 'a"; DROP SCHEMA public; --' }],
    ['a schema with a hyphen', { schema: 'my-schema' }],
    ['a schema that is not a string', { schema: 42 }],
  ])('refuses %s (CMS_362) before running anything', async (_label, options) => {
    const seen: string[] = [];
    let thrown: unknown;
    try {
      await setupCmsTables(async sql => {
        seen.push(sql);
      }, options as never);
    } catch (error) {
      thrown = error;
    }

    expect((thrown as { code: string }).code).toBe('CMS_362');
    expect(seen).toEqual([]);
  });

  it('stops at the first refused statement and reports which one (CMS_361)', async () => {
    const seen: string[] = [];
    let thrown: unknown;
    try {
      await setupCmsTables(async sql => {
        seen.push(sql);
        if (seen.length === 5) throw new Error('permission denied for schema app');
      }, { schema: 'public' });
    } catch (error) {
      thrown = error;
    }

    const error = thrown as { code: string; context: { statementIndex: number; statement: string; error: string } };
    expect(error.code).toBe('CMS_361');
    expect(error.context.statementIndex).toBe(4);
    expect(error.context.statement).toBe(CMS_SETUP_STATEMENTS[3].slice(0, 200));
    expect(error.context.error).toBe('permission denied for schema app');
    expect(seen).toHaveLength(5);
  });

  it('reports a refusal that is not an Error object', async () => {
    let thrown: unknown;
    try {
      await setupCmsTables(async () => {
        throw 'connection reset';
      }, { schema: 'public' });
    } catch (error) {
      thrown = error;
    }

    expect((thrown as { context: { error: string } }).context.error).toBe('connection reset');
  });
});

describe('schemaStatement', () => {
  it('sets the schema for the current transaction only, so a pooled connection does not keep it', () => {
    expect(schemaStatement('app')).toBe('SET LOCAL search_path TO "app"');
  });

  it('keeps the case of the name by quoting it', () => {
    expect(schemaStatement('Tenant_B')).toBe('SET LOCAL search_path TO "Tenant_B"');
  });

  it('refuses a name that is not a plain identifier', () => {
    expect(() => schemaStatement('a b')).toThrowError(expect.objectContaining({ code: 'CMS_362' }));
    expect(assertSchemaName('ok_1')).toBe('ok_1');
  });

  it.each([
    ['ok_1', true],
    ['_leading', true],
    ['1digit', false],
    ['a-b', false],
    ['a"b', false],
    ['', false],
    [undefined, false],
    [42, false],
  ])('isSchemaName(%j) is %s', (value, expected) => {
    expect(isSchemaName(value)).toBe(expected);
  });
});
