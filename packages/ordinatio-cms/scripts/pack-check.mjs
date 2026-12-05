// Packs the package, installs the tarball into an empty project, and proves
// what a stranger would rely on: every documented import resolves and has its
// types, the command-line tool runs, the example in AGENTS.md works as
// written, and a small second site (scripts/second-site.mjs) runs. Needs the network (the install fetches the package's own
// dependencies). Run with `pnpm check:pack`.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const scratch = mkdtempSync(join(tmpdir(), 'cms-pack-check-'));
const run = (command, args, cwd, input) => execFileSync(command, args, { cwd, encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
const problems = [];
const check = (condition, message) => { if (!condition) problems.push(message); };

try {
  const packDir = join(scratch, 'pack');
  mkdirSync(packDir);
  run('pnpm', ['pack', '--pack-destination', packDir], root);
  const tarball = join(packDir, readdirSync(packDir).find(name => name.endsWith('.tgz')));

  const project = join(scratch, 'project');
  mkdirSync(project);
  writeFileSync(join(project, 'package.json'), JSON.stringify({ name: 'cms-pack-check', private: true, type: 'module' }));
  // react and zod are peer dependencies a real project already has.
  run('npm', ['install', tarball, 'react@18', 'zod@4', '--no-audit', '--no-fund', '--legacy-peer-deps', '--silent'], project);

  // 1. Every documented import resolves to real code.
  const importsScript = `
    const wanted = {
      '@ordinatio/cms': ['describeCms', 'createCmsApi', 'createCmsPublicApi', 'createFileStorage', 'renderPage'],
      '@ordinatio/cms/schemas': [],
      '@ordinatio/cms/errors': ['hasCmsRef'],
      '@ordinatio/cms/variations': ['isMasterView'],
      '@ordinatio/cms/editor': ['GenericSectionForm'],
    };
    for (const [specifier, names] of Object.entries(wanted)) {
      const module = await import(specifier);
      if (Object.keys(module).length === 0) throw new Error(specifier + ' exports nothing');
      for (const name of names) if (typeof module[name] === 'undefined') throw new Error(specifier + ' lacks ' + name);
    }
    console.log('imports ok');
  `;
  check(run('node', ['--input-type=module', '-e', importsScript], project).includes('imports ok'), 'a documented import did not resolve');

  // 2. Every documented import has types a TypeScript project can use.
  writeFileSync(join(project, 'types.ts'), [
    "import { describeCms, createCmsApi, type CmsDescription } from '@ordinatio/cms';",
    "import * as schemas from '@ordinatio/cms/schemas';",
    "import { hasCmsRef } from '@ordinatio/cms/errors';",
    "import { isMasterView } from '@ordinatio/cms/variations';",
    "import { GenericSectionForm } from '@ordinatio/cms/editor';",
    "export const report: Promise<CmsDescription> = describeCms();",
    "export const refs: boolean = hasCmsRef(new Error('x'), 'CMS_1') || isMasterView({ route: '/' });",
    "export const keep = [createCmsApi, schemas, GenericSectionForm];",
  ].join('\n'));
  const tsc = join(dirname(createRequire(join(root, 'package.json')).resolve('typescript/package.json')), 'bin', 'tsc');
  try {
    run('node', [tsc, '--noEmit', '--strict', '--module', 'esnext', '--moduleResolution', 'bundler', '--target', 'es2022', '--skipLibCheck', '--jsx', 'react-jsx', 'types.ts'], project);
  } catch (error) {
    problems.push(`types did not resolve: ${String(error.stdout ?? error.message).slice(0, 600)}`);
  }

  // 3. The command-line tool runs.
  check(run('npx', ['--no-install', 'ordinatio-cms', 'setup-sql'], project).startsWith('BEGIN;'), 'ordinatio-cms setup-sql did not print the setup script');

  // 4. The example in AGENTS.md works as written, from the installed package.
  const guide = readFileSync(join(project, 'node_modules/@ordinatio/cms/AGENTS.md'), 'utf8');
  const example = /```js\n([\s\S]*?)```/.exec(guide.slice(guide.indexOf('## A working example')))?.[1];
  check(Boolean(example), 'AGENTS.md was not packed or has no example');
  if (example) {
    writeFileSync(join(project, 'example.mjs'), `${example}\nconsole.log('example ok', page.route, html.length > 1000);`);
    check(run('node', ['example.mjs'], project).includes('example ok /about true'), 'the AGENTS.md example did not produce a page');
  }

  // 5. A second site with three pages, edits, sign-in, the public handlers and
  // the editor preview, written against nothing but the installed package.
  writeFileSync(join(project, 'second-site.mjs'), readFileSync(join(root, 'scripts', 'second-site.mjs')));
  try {
    check(run('node', ['second-site.mjs'], project).includes('second site ok'), 'the second site did not run');
  } catch (error) {
    problems.push(`the second site failed:\n${String(error.stderr ?? error.message).slice(0, 800)}`);
  }
} catch (error) {
  problems.push(`the check itself failed: ${String(error.stderr ?? error.message).slice(0, 800)}`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

if (problems.length > 0) {
  console.error(`Pack check failed:\n${problems.map(problem => `  - ${problem}`).join('\n')}`);
  process.exit(1);
}
console.log('Pack check passed: the tarball installs, every documented import resolves with types, the CLI runs, the AGENTS.md example works, and the second site runs.');
