import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // e2e/ holds Playwright specs, which run under their own runner.
    exclude: [...configDefaults.exclude, 'e2e/**'],
    globals: true,
    environment: 'node',
    reporters: process.env.PUGIL_ENABLED === 'true'
      ? ['default', './src/pugil-reporter.ts']
      : ['default'],
    // Task #82: type-only compile-time tests (*.test-d.ts) for the
    // publisher contract (content-item.ts / publish-context.ts ship zero
    // runtime code). Vitest's default typecheck.include
    // (**/*.{test,spec}-d.{ts,tsx}) already matches these; enabled:true
    // makes `vitest run` type-check them with a real tsc pass as part of
    // the normal test run, so a broken/missing @ts-expect-error directive
    // fails the suite instead of being silently skipped.
    //
    // tsconfig is deliberately scoped to tsconfig.typecheck.json (include:
    // src/publisher/**/*.ts only), NOT this package's own tsconfig.json
    // (include: src/**/*.ts). TypeScript type-checking is whole-program —
    // pointing typecheck at the real tsconfig.json surfaces 10 PRE-EXISTING,
    // unrelated "visual" is not assignable to SectionCategory errors in
    // feature-sections.ts/custom-sections.ts as fatal
    // "Unhandled Errors" on every single test run, forever, regardless of
    // which test file is targeted. Confirmed by direct trial during Task
    // #82's own build: this is not a filter or a `vitest run <path>` scoping
    // problem, it is inherent to whole-program typechecking. Do not widen
    // this tsconfig's include without first fixing those pre-existing errors
    // (tracked: state.md 2026-08-06, Task #82 entry).
    typecheck: {
      enabled: true,
      tsconfig: './tsconfig.typecheck.json',
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      exclude: ['node_modules', '**/*.d.ts', '**/*.test-d.ts', '**/*.config.*', '**/pugil-reporter.ts'],
      thresholds: {
        statements: 70,
        branches: 60,
        functions: 70,
        lines: 70,
      },
    },
  },
});
