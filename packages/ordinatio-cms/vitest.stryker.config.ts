import { configDefaults, defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config';

// Stryker runs the tests against instrumented copies of the source. These two
// compare rendered output and read the raw source files, so they cannot pass
// there; the normal test run covers them.
export default mergeConfig(
  base,
  defineConfig({
    test: {
      exclude: [...configDefaults.exclude, 'e2e/**', 'src/independence/**', 'src/themes/studio/index.test.ts'],
    },
  }),
);
