import { describe, expect, it } from 'vitest';
import { uniqueViolation } from './file/failures';
import { uniqueViolationColumns } from './violations';

const p2002 = (meta: unknown) => ({ code: 'P2002', meta });

describe('which columns a unique violation is about', () => {
  it('reads a plain column list, as file storage reports it', () => {
    expect(uniqueViolationColumns(uniqueViolation('cmsSectionPresetVersion', ['presetId', 'version']))).toEqual(['presetId', 'version']);
  });

  it('reads the fields a driver adapter reports, without their quotes', () => {
    const meta = { modelName: 'CmsSectionPresetVersion', driverAdapterError: { cause: { constraint: { fields: ['"presetId"', 'version'] } } } };
    expect(uniqueViolationColumns(p2002(meta))).toEqual(['presetId', 'version']);
  });

  it('splits a constraint name into its parts', () => {
    expect(uniqueViolationColumns(p2002({ target: 'CmsSectionPresetVersion_presetId_version_key' }))).toEqual(['CmsSectionPresetVersion', 'presetId', 'version', 'key']);
    expect(uniqueViolationColumns(p2002({ target: 'Thing_conversionRate_key' }))).not.toContain('version');
  });

  it('splits the constraint name a newer driver adapter reports as its index', () => {
    const meta = { driverAdapterError: { cause: { constraint: { index: 'CmsArtifactVersion_artifactId_version_key' } } } };
    expect(uniqueViolationColumns(p2002(meta))).toEqual(['CmsArtifactVersion', 'artifactId', 'version', 'key']);
  });

  it('prefers the column list over the index when both are present', () => {
    const meta = { driverAdapterError: { cause: { constraint: { fields: ['name'], index: 'Thing_version_key' } } } };
    expect(uniqueViolationColumns(p2002(meta))).toEqual(['name']);
  });

  it('prefers the column list when both are present', () => {
    expect(uniqueViolationColumns(p2002({ target: ['name'], driverAdapterError: { cause: { constraint: { fields: ['version'] } } } }))).toEqual(['name']);
  });

  it('says nothing when the failure does not say, or is not a unique violation', () => {
    for (const error of [p2002(undefined), p2002({}), p2002({ target: 7 }), p2002({ target: ['a', 1] }), p2002({ driverAdapterError: { cause: {} } }), p2002({ driverAdapterError: { cause: { constraint: { index: 7 } } } }), { code: 'P2025', meta: { target: ['version'] } }, new Error('x'), null, undefined, 'P2002']) {
      expect(uniqueViolationColumns(error)).toBeNull();
    }
  });
});
