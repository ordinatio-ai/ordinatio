// Checks the package is shaped so a published install works: every import the
// source tree allows is also allowed in the published package, and every file
// the published package points at exists after a build. Run after `pnpm build`
// (the prepack script does both).

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const problems = [];

const sourceKeys = Object.keys(manifest.exports ?? {}).sort();
const published = manifest.publishConfig?.exports ?? {};
const publishedKeys = Object.keys(published).sort();

for (const key of sourceKeys) if (!publishedKeys.includes(key)) problems.push(`exports has "${key}" but publishConfig.exports does not, so a published install could not import it`);
for (const key of publishedKeys) if (!sourceKeys.includes(key)) problems.push(`publishConfig.exports has "${key}" but exports does not`);

const targets = [manifest.publishConfig?.main, manifest.publishConfig?.types];
for (const entry of Object.values(published)) targets.push(entry.import, entry.types);
for (const target of targets) {
  if (!target) problems.push('publishConfig has an entry with no main, types or import');
  else if (!target.startsWith('./dist/')) problems.push(`${target} is not under ./dist`);
  else if (!existsSync(join(root, target))) problems.push(`${target} does not exist; run the build first`);
}

for (const file of manifest.files ?? []) if (!existsSync(join(root, file))) problems.push(`files lists "${file}", which does not exist`);
for (const [name, target] of Object.entries(manifest.bin ?? {})) if (!existsSync(join(root, target))) problems.push(`bin "${name}" points at ${target}, which does not exist`);

if (problems.length > 0) {
  console.error(`Package check failed:\n${problems.map(problem => `  - ${problem}`).join('\n')}`);
  process.exit(1);
}
console.log(`Package check passed: ${publishedKeys.length} entry points, ${targets.length} files, ${manifest.files.length} listed paths.`);
