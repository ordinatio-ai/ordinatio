// ===========================================
// TESTS: static-config — staticConfigToData
// ===========================================
// Direct co-located pin for the leaf function extracted from builder.ts
// (Task #79/W18C, to break the builder.ts <-> resolve-data-source.ts
// import cycle). Also indirectly exercised through builder.test.ts's
// static-dataSource-fallback cases, but this file pins the function's own
// empty-vs-populated-config contract directly.
// ===========================================

import { describe, it, expect } from 'vitest';
import { staticConfigToData } from './static-config';

describe('staticConfigToData', () => {
  it('returns null for an empty config object (B7: returning {} instead of null would shadow the slot\'s real props downstream — debt.md CMS-4)', () => {
    expect(staticConfigToData({})).toBeNull();
  });

  it('returns null for a null or undefined config (B7: a missing config must mean "no data source", not an empty-object data value)', () => {
    expect(staticConfigToData(null)).toBeNull();
    expect(staticConfigToData(undefined)).toBeNull();
  });

  it('returns the config itself, unmodified, when it has at least one key (B7: cloning or stripping keys would silently drop real slot content)', () => {
    const config = { heading: 'Welcome', items: [1, 2, 3] };
    expect(staticConfigToData(config)).toBe(config);
  });
});
