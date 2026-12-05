// Runs the shared storage behaviour against a real Postgres database through
// a real Prisma client, so file storage and Postgres are held to the same
// cases. Needs the Postgres command-line tools, a Prisma client generated
// from a schema that contains the CMS models, and permission to create a
// database, so it only runs when asked for:
//   CMS_POSTGRES_DB_TEST=1 pnpm vitest run src/storage/behavior/postgres.db.test.ts

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, POSTGRES_TESTS_ENABLED, type TestDatabase } from '../postgres-test-db';
import { CMS_STORAGE_BEHAVIOR } from './index';

describe.skipIf(!POSTGRES_TESTS_ENABLED)('the shared storage behaviour, on a real Postgres database', () => {
  let database: TestDatabase;

  beforeAll(async () => {
    database = await createTestDatabase();
  });
  afterAll(async () => {
    await database?.drop();
  });

  it('runs the same cases file storage runs, each named once', () => {
    const names = CMS_STORAGE_BEHAVIOR.map(behaviour => behaviour.name);

    expect(names.length).toBe(28);
    expect(new Set(names).size).toBe(names.length);
    expect(database.storage.cmsView).toBeDefined();
  });

  for (const behaviour of CMS_STORAGE_BEHAVIOR) {
    it(behaviour.name, () => expect(behaviour.run(database.storage)).resolves.toBeUndefined());
  }
});
