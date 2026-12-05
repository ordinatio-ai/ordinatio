import { describe, expect, it } from 'vitest';
import { CMS_ERRORS, cmsError } from '../errors';
import { STORAGE_ERRORS } from './storage-errors';

describe('storage error registry', () => {
  it('holds exactly the storage codes, each keyed by its own code', () => {
    expect(Object.keys(STORAGE_ERRORS)).toEqual(['CMS_360', 'CMS_361', 'CMS_362', 'CMS_363', 'CMS_364', 'CMS_365', 'CMS_366', 'CMS_367', 'CMS_368']);
    for (const [key, definition] of Object.entries(STORAGE_ERRORS)) {
      expect(definition.code).toBe(key);
    }
  });

  it('CMS_360 points at the adapter and tells the reader to add the models', () => {
    const definition = STORAGE_ERRORS.CMS_360;
    expect(definition.file).toBe('storage/postgres.ts');
    expect(definition.function).toBe('createPostgresStorage');
    expect(definition.severity).toBe('critical');
    expect(definition.recoverable).toBe(false);
    expect(definition.diagnosis.map(d => d.step)).toEqual(['Read context.missing', 'Add the CMS models']);
  });

  it('CMS_361 points at setup and says re-running is safe', () => {
    const definition = STORAGE_ERRORS.CMS_361;
    expect(definition.file).toBe('storage/setup.ts');
    expect(definition.function).toBe('setupCmsTables');
    expect(definition.recoverable).toBe(true);
    expect(definition.diagnosis.map(d => d.step)).toEqual([
      'Read context.error',
      'If the message mentions an expired or timed-out transaction',
      'Re-run setup',
    ]);
    expect(definition.diagnosis[1].check).toContain('timeout option of $transaction');
    expect(definition.diagnosis[2].check).toContain('safe to repeat');
  });

  it('CMS_362 points at the schema check and says what a valid name is', () => {
    const definition = STORAGE_ERRORS.CMS_362;
    expect(definition.file).toBe('storage/setup.ts');
    expect(definition.function).toBe('assertSchemaName');
    expect(definition.description).toContain('plain identifier');
    expect(definition.diagnosis[0].check).toContain('letters, digits and underscores');
  });

  it('the file-storage codes point at the code that raises them and say what to do', () => {
    const raisedBy = Object.fromEntries(Object.values(STORAGE_ERRORS).map(definition => [definition.code, `${definition.file}#${definition.function}`]));
    expect(raisedBy).toMatchObject({
      CMS_363: 'storage/file/failures.ts#unsupported',
      CMS_364: 'storage/file/failures.ts#refusedValue',
      CMS_365: 'storage/file/failures.ts#unreadableFile',
      CMS_366: 'storage/file/working-set.ts#WorkingSet.flush',
      CMS_367: 'storage/file/gate.ts#Gate.exclusive',
      CMS_368: 'storage/copy.ts#copyCmsContent',
    });
    expect(STORAGE_ERRORS.CMS_363.description).toContain('refuses rather than answer');
    expect(STORAGE_ERRORS.CMS_365.diagnosis[0].check).toContain('context.reason');
    expect(STORAGE_ERRORS.CMS_366.diagnosis[1].step).toBe('Check context.notRestored');
    expect(STORAGE_ERRORS.CMS_367.diagnosis[0].check).toContain('handle the callback receives');
    expect(STORAGE_ERRORS.CMS_368.recoverable).toBe(true);
    for (const definition of Object.values(STORAGE_ERRORS)) {
      expect(definition.diagnosis.length, definition.code).toBeGreaterThan(0);
    }
  });

  it('is merged into the package registry, so cmsError() resolves both codes with their context', () => {
    expect(CMS_ERRORS.CMS_360).toBe(STORAGE_ERRORS.CMS_360);
    const built = cmsError('CMS_361', { statementIndex: 3 });
    expect(built.code).toBe('CMS_361');
    expect(built.ref).toMatch(/^CMS_361-\d{8}T\d{6}$/);
    expect(built.context).toEqual({ statementIndex: 3 });
  });
});
