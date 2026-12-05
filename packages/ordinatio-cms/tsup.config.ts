import { defineConfig } from 'tsup';

// Two separate build configs, not one shared one — the server-safe root
// (index.ts) and the pure-data `variations` subpath must NEVER carry a
// 'use client' banner (they're imported by server/RSC code and plain
// Node scripts); the NEW `editor` subpath (Task #157) is real React
// (GenericSectionForm) and needs exactly that banner, matching
// @ordinatio/ui's own established tsup.config.ts precedent, scoped to
// this one entry only so it can't leak onto the other two.
//
// Neither config sets `clean: true` — tsup runs an array of configs
// concurrently, and a `clean` step on one config wipes the WHOLE shared
// `dist/` directory, including anything the other config already wrote (a
// real race, not just a theoretical one for 2 configs sharing one outDir).
// The package.json `build` script cleans once, as its own separate
// deterministic first step, before either config runs at all.
export default defineConfig([
  {
    // One output file per documented import: the root, the browser-safe
    // variations entry, and the two small subpaths the package root does not
    // carry. Each ships its type declarations, or a TypeScript consumer gets
    // an untyped module. src/package-manifest.test.ts holds the entries and
    // package.json's export lists to the same set.
    entry: {
      index: 'src/index.ts',
      'variations/client': 'src/variations/client.ts',
      schemas: 'src/schemas.ts',
      errors: 'src/errors.ts',
    },
    format: ['esm'],
    dts: true,
  },
  {
    // Object form (not a bare array entry) so the output path keeps its
    // "editor/" prefix (dist/editor/client.mjs) — a single-entry array form
    // has no sibling entry to compute a common root against, so tsup drops
    // the directory and flattens the output to dist/client.mjs instead.
    entry: { 'editor/client': 'src/editor/client.tsx' },
    format: ['esm'],
    dts: true,
    external: ['react'],
    banner: { js: "'use client';" },
  },
]);
