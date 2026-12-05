// A throwaway Postgres database for the tests that need a real one: created,
// given the CMS tables by the same setup script a host runs, reached through
// a real Prisma client, and dropped afterwards.

import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createPostgresStorage } from './postgres';
import { runCli } from './setup-cli';
import type { CmsStorage } from './types';

export const POSTGRES_TESTS_ENABLED = process.env.CMS_POSTGRES_DB_TEST?.trim() === '1';

export interface TestDatabase {
  storage: CmsStorage;
  drop(): Promise<void>;
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const database = `cms_test_${process.pid}_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const out: string[] = [];
  if (runCli(['setup-sql'], { out: line => out.push(line), err: line => out.push(`ERR ${line}`) }) !== 0) {
    throw new Error(`setup-sql failed: ${out.join('\n')}`);
  }

  execFileSync('createdb', [database]);
  execFileSync('psql', ['-v', 'ON_ERROR_STOP=1', '-q', database], { input: `${out.join('\n')}\n`, stdio: ['pipe', 'pipe', 'pipe'] });

  // The Prisma client and its pg adapter are found through the repository's
  // hoisted dependencies; the package itself declares neither.
  const require = createRequire(import.meta.url);
  const { PrismaClient } = require('@prisma/client');
  const { PrismaPg } = require('@prisma/adapter-pg');
  const host = process.env.PGHOST ?? 'localhost';
  const port = process.env.PGPORT ?? '5432';
  const user = process.env.PGUSER ?? process.env.USER ?? 'postgres';
  const password = process.env.PGPASSWORD ? `:${encodeURIComponent(process.env.PGPASSWORD)}` : '';
  const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: `postgresql://${user}${password}@${host}:${port}/${database}` }) });

  return {
    storage: createPostgresStorage(client),
    async drop() {
      await client.$disconnect();
      execFileSync('dropdb', ['--if-exists', database]);
    },
  };
}

// no-test-ok — test support, exercised by the database tests that use it.
