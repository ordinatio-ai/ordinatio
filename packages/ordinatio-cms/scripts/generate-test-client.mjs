// Builds a Prisma client from prisma/cms.prisma so the Postgres tests can run
// on their own. The shipped schema file holds only the tables; this adds the
// generator and datasource blocks around it in a scratch folder.

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const scratch = join(root, '.tmp-schema');
mkdirSync(scratch, { recursive: true });

const header = 'generator client {\n  provider = "prisma-client-js"\n}\n\ndatasource db {\n  provider = "postgresql"\n}\n\n';
writeFileSync(join(scratch, 'schema.prisma'), header + readFileSync(join(root, 'prisma', 'cms.prisma'), 'utf8'));
execFileSync('pnpm', ['exec', 'prisma', 'generate', '--schema', join(scratch, 'schema.prisma')], { cwd: root, stdio: 'inherit' });
