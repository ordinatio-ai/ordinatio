// Regenerates sql/setup.sql and src/storage/setup-sql.ts from prisma/cms.prisma.
// Run from this package after changing the fragment:
//   node scripts/generate-setup-sql.mjs
// Prisma writes the CREATE statements; this script only makes each one safe to
// repeat, because setup SQL that fails on its second run, or that could
// alter a table already holding content, is not safe to hand to a new project.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fragment = readFileSync(join(root, 'prisma', 'cms.prisma'), 'utf8');

const work = mkdtempSync(join(tmpdir(), 'cms-setup-sql-'));
const schemaPath = join(work, 'schema.prisma');
writeFileSync(
  schemaPath,
  `datasource db {\n  provider = "postgresql"\n}\n\ngenerator client {\n  provider = "prisma-client-js"\n}\n\n${fragment}`,
);

const prismaCwd = process.env.CMS_PRISMA_CWD?.trim() || join(root, '..', 'database');
const raw = execFileSync('npx', ['prisma', 'migrate', 'diff', '--from-empty', '--to-schema', schemaPath, '--script'], {
  cwd: prismaCwd,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
});

function splitStatements(sql) {
  const statements = [];
  let current = [];
  for (const line of sql.split('\n')) {
    if (current.length === 0 && (line.startsWith('--') || line.trim() === '')) continue;
    current.push(line);
    if (line.trimEnd().endsWith(';')) {
      statements.push(current.join('\n'));
      current = [];
    }
  }
  if (current.length > 0) throw new Error(`unterminated statement: ${current.join(' ').slice(0, 80)}`);
  return statements;
}

function guarded(statement) {
  return `DO $cms$ BEGIN\n  ${statement.replace(/\n/g, '\n  ')}\nEXCEPTION WHEN duplicate_object THEN NULL;\nEND $cms$;`;
}

function makeRepeatable(statement) {
  // The statements name no schema and create none; whoever runs them
  // selects the schema first.
  if (statement.startsWith('CREATE SCHEMA')) return null;
  if (statement.startsWith('CREATE TYPE')) return guarded(statement);
  if (statement.startsWith('CREATE TABLE ')) return statement.replace('CREATE TABLE ', 'CREATE TABLE IF NOT EXISTS ');
  if (statement.startsWith('CREATE UNIQUE INDEX ')) {
    return statement.replace('CREATE UNIQUE INDEX ', 'CREATE UNIQUE INDEX IF NOT EXISTS ');
  }
  if (statement.startsWith('CREATE INDEX ')) return statement.replace('CREATE INDEX ', 'CREATE INDEX IF NOT EXISTS ');
  if (statement.startsWith('ALTER TABLE') && statement.includes('ADD CONSTRAINT')) return guarded(statement);
  throw new Error(`no repeatable form known for: ${statement.slice(0, 80)}`);
}

const statements = splitStatements(raw)
  .map(statement => makeRepeatable(statement.trimStart()))
  .filter(statement => statement !== null)
  .map(statement => statement.replaceAll('"public".', ''));

if (!statements.some(statement => statement.startsWith('CREATE TABLE IF NOT EXISTS '))) {
  throw new Error('Prisma produced no CREATE TABLE statements; refusing to overwrite the setup files.');
}

const fragmentSha256 = createHash('sha256').update(fragment, 'utf8').digest('hex');

const header = `-- Adds whatever is missing of the CMS tables, their indexes, the links between
-- them and the enum types. Safe to run more than once. It never drops or
-- renames anything and never changes a column or a row; on a table that
-- already exists it can only add an index or a link that table lacks.
-- Generated from prisma/cms.prisma by scripts/generate-setup-sql.mjs; do not
-- edit by hand.
`;
writeFileSync(join(root, 'sql', 'setup.sql'), `${header}\n${statements.join('\n\n')}\n`);

const moduleSource = `// Generated from prisma/cms.prisma by scripts/generate-setup-sql.mjs; do not
// edit by hand. Kept as a module, not only a .sql file, so the statements
// survive bundling and need no file lookup at run time.

/** SHA-256 of the prisma/cms.prisma these statements were generated from. */
export const CMS_SETUP_FRAGMENT_SHA256 = '${fragmentSha256}';

export const CMS_SETUP_STATEMENTS: readonly string[] = [
${statements.map(statement => `  ${JSON.stringify(statement)},`).join('\n')}
];

// no-test-ok — generated data.
`;
writeFileSync(join(root, 'src', 'storage', 'setup-sql.ts'), moduleSource);

console.log(`wrote ${statements.length} statements to sql/setup.sql and src/storage/setup-sql.ts`);
