import { describe, expect, it } from 'vitest';
import { CMS_ERRORS, cmsError } from '../errors';
import { API_ERRORS } from './api-errors';

describe('editing API error registry', () => {
  it('holds exactly the API codes, each keyed by its own code and present in the merged registry', () => {
    expect(Object.keys(API_ERRORS)).toEqual(['CMS_370', 'CMS_371']);
    for (const [key, definition] of Object.entries(API_ERRORS)) {
      expect(definition.code).toBe(key);
      expect(CMS_ERRORS[key]).toBe(definition);
    }
  });

  it('tells the reader what authorize must be and must return', () => {
    expect(API_ERRORS.CMS_370.description).toContain('authorize');
    expect(API_ERRORS.CMS_370.diagnosis[0].check).toContain('userId, organizationId, storage');
    expect(API_ERRORS.CMS_371.diagnosis.map(step => step.check).join(' ')).toContain('Response');
  });

  it('builds a full diagnostic for each code', () => {
    for (const code of Object.keys(API_ERRORS)) {
      const built = cmsError(code);
      expect(built.code).toBe(code);
      expect(built.ref.startsWith(`${code}-`)).toBe(true);
      expect(built.diagnosis.length).toBeGreaterThan(0);
    }
  });
});
