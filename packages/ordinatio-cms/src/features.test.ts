import { describe, it, expect } from 'vitest';
import { isFeatureEnabled, requireCmsEnabled, CMS_FEATURES, CMS_DEFAULT_FLAGS } from './features';

describe('isFeatureEnabled', () => {
  it('returns true by default for all flags', () => {
    for (const flag of Object.values(CMS_FEATURES)) {
      expect(isFeatureEnabled(flag)).toBe(true);
    }
  });

  it('respects explicit false', () => {
    expect(isFeatureEnabled(CMS_FEATURES.CMS_SSG, { CMS_SSG: false })).toBe(false);
  });

  it('falls back to default when flag not in provided map', () => {
    expect(isFeatureEnabled(CMS_FEATURES.CMS_FEEDS, { CMS_ENABLED: true })).toBe(true);
  });

  it('returns true when no flags provided', () => {
    expect(isFeatureEnabled(CMS_FEATURES.CMS_ENABLED, undefined)).toBe(true);
  });
});

describe('requireCmsEnabled', () => {
  it('does not throw when enabled', () => {
    expect(() => requireCmsEnabled({ CMS_ENABLED: true })).not.toThrow();
  });

  it('throws when disabled', () => {
    expect(() => requireCmsEnabled({ CMS_ENABLED: false })).toThrow('CMS module is disabled');
  });

  it('does not throw with no flags (default enabled)', () => {
    expect(() => requireCmsEnabled()).not.toThrow();
  });
});

describe('CMS_DEFAULT_FLAGS', () => {
  it('has an entry for every feature, each defaulting to true — exact key set, no extras', () => {
    // Real values, not presence: toBeDefined passes with `false` defaults,
    // which would silently disable features for consumers with no flag map.
    for (const flag of Object.values(CMS_FEATURES)) {
      expect(CMS_DEFAULT_FLAGS[flag]).toBe(true);
    }
    expect(Object.keys(CMS_DEFAULT_FLAGS).sort()).toEqual(
      [...Object.values(CMS_FEATURES)].sort()
    );
  });

  it('all defaults are true', () => {
    for (const value of Object.values(CMS_DEFAULT_FLAGS)) {
      expect(value).toBe(true);
    }
  });
});
