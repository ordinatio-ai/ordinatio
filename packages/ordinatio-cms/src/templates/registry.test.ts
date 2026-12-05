// ===========================================
// TESTS: Custom template registry tier (Batch 11, Task #148)
// ===========================================
// Proves getCustomTemplate/listCustomTemplates are genuinely org-scoped at
// the query itself (not fetch-then-check), customTemplateRowToDefinition
// produces a real, usable TemplateDefinition shape (documentWrapper
// present, gallery synthesized honestly), and the EXISTING code-registry
// functions (getTemplate/listTemplates) are completely unaffected by this
// addition — zero regression to the global, sync tier.
// ===========================================

import { describe, it, expect, vi } from 'vitest';
// Register every real launch-collection template so the "existing registry
// unaffected" tests below can assert against REAL, known templates — a
// stronger, more falsifiable regression proof than checking function
// existence alone (a WorldClass round-1 finding: the original version of
// that test was true before this diff and would stay true even if a
// subtler regression — e.g. shared in-memory state corruption — were
// introduced below it).
import './presets';
import {
  getCustomTemplate,
  listCustomTemplates,
  customTemplateRowToDefinition,
  getTemplate,
  listTemplates,
  getTemplateCount,
  resolveTemplateCandidates,
} from './registry';
import { standardDocumentWrapper } from './presets/document-wrapper';
import { activateTheme } from '../themes/activate';
import { exampleBrandTheme } from '../themes/example-brand-theme';

activateTheme(exampleBrandTheme);

function makeFakeDb(rows: Array<{ id: string; organizationId: string; name: string; description: string | null; category: string; collection: string; defaultSections: unknown; defaultTheme: unknown }>) {
  return {
    cmsCustomTemplate: {
      findFirst: vi.fn(async ({ where }: { where: { id: string; organizationId: string } }) =>
        rows.find((r) => r.id === where.id && r.organizationId === where.organizationId) ?? null,
      ),
      findMany: vi.fn(async ({ where }: { where: { organizationId: string } }) =>
        rows.filter((r) => r.organizationId === where.organizationId),
      ),
    },
  };
}

const REAL_ROW = {
  id: 'tmpl_1',
  organizationId: 'org-a',
  name: 'Hub Template 1',
  description: 'Captured from /custom',
  category: 'landing',
  collection: 'custom',
  defaultSections: [
    { slotName: 'hero', component: 'hero-feature', expectedDataSource: 'static', required: true },
  ],
  defaultTheme: { colors: {}, typography: {}, spacing: {}, effects: {} },
};

describe('getCustomTemplate', () => {
  it('returns the template when id AND organizationId both match', async () => {
    const db = makeFakeDb([REAL_ROW]);
    const result = await getCustomTemplate(db, 'org-a', 'tmpl_1');
    expect(result?.id).toBe('tmpl_1');
    expect(result?.name).toBe('Hub Template 1');
  });

  it('returns null for a real id under a DIFFERENT organizationId — org-scoped at the query, not a fetch-then-check', async () => {
    const db = makeFakeDb([REAL_ROW]);
    const result = await getCustomTemplate(db, 'org-b', 'tmpl_1');
    expect(result).toBeNull();
    // Confirm the scoping happened INSIDE the query (both id and
    // organizationId passed to findFirst's where clause), not via a
    // separate app-level check after an unscoped fetch.
    expect(db.cmsCustomTemplate.findFirst).toHaveBeenCalledWith({ where: { id: 'tmpl_1', organizationId: 'org-b' } });
  });

  it('returns null for a genuinely nonexistent id', async () => {
    const db = makeFakeDb([REAL_ROW]);
    expect(await getCustomTemplate(db, 'org-a', 'does-not-exist')).toBeNull();
  });
});

describe('listCustomTemplates', () => {
  it('returns only the requesting org\'s own templates', async () => {
    const otherOrgRow = { ...REAL_ROW, id: 'tmpl_2', organizationId: 'org-b', name: 'Org B Template' };
    const db = makeFakeDb([REAL_ROW, otherOrgRow]);
    const result = await listCustomTemplates(db, 'org-a');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('tmpl_1');
  });

  it('returns an empty array for an org with no custom templates', async () => {
    const db = makeFakeDb([REAL_ROW]);
    expect(await listCustomTemplates(db, 'org-with-nothing')).toEqual([]);
  });

  it('Task #168: a single malformed row (defaultSections not an array) is skipped, not fatal — every OTHER template (custom and, transitively via resolveTemplateCandidates, code-registered) is unaffected', async () => {
    const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const malformedRow = { ...REAL_ROW, id: 'tmpl_bad', defaultSections: 'not-an-array' as never };
      const goodRow = { ...REAL_ROW, id: 'tmpl_good', name: 'A Good Template' };
      const db = makeFakeDb([malformedRow, goodRow]);

      const result = await listCustomTemplates(db, 'org-a');

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('tmpl_good');
      expect(consoleWarnSpy).toHaveBeenCalledWith(expect.stringContaining('tmpl_bad'));
    } finally {
      consoleWarnSpy.mockRestore();
    }
  });
});

describe('customTemplateRowToDefinition', () => {
  it('always uses standardDocumentWrapper — never stored, never a per-row function', () => {
    const def = customTemplateRowToDefinition(REAL_ROW);
    expect(def.documentWrapper).toBe(standardDocumentWrapper);
  });

  it('synthesizes an honest gallery — includedSections derived from the real captured defaultSections', () => {
    const def = customTemplateRowToDefinition(REAL_ROW);
    expect(def.gallery.includedSections).toEqual(['hero-feature']);
    expect(def.gallery.thumbnailSvg).toBe('');
  });

  it('falls back to the row name as the gallery tagline when description is null', () => {
    const def = customTemplateRowToDefinition({ ...REAL_ROW, description: null });
    expect(def.description).toBe('');
    expect(def.gallery.tagline).toBe('Hub Template 1');
  });

  it('throws a named, diagnosable error when defaultSections is not an array — fails loud, never silently casts malformed Json', () => {
    // There's no write path in this task that could honestly produce this
    // (Task #149's route must validate on write) — this proves the READ
    // path doesn't blindly trust untrusted Json forever after regardless.
    // ModuleError carries code/ref as PROPERTIES, not embedded in .message —
    // assert the code directly, matching this file's own established
    // CMS_307/CMS_308 test convention (templates.test.ts), not a message regex.
    let thrown: unknown;
    try {
      customTemplateRowToDefinition({ ...REAL_ROW, defaultSections: { not: 'an array' } });
    } catch (e) {
      thrown = e;
    }
    expect((thrown as { code: string } | undefined)?.code).toBe('CMS_341');
    expect((thrown as { ref: string } | undefined)?.ref).toMatch(/^CMS_341-\d{8}T\d{6}$/);

    expect(() => customTemplateRowToDefinition({ ...REAL_ROW, defaultSections: null })).toThrow();
  });
});

describe('resolveTemplateCandidates (Task #154 — two-tier merge)', () => {
  it('with zero custom templates, returns a pool identical in content AND ORDER to listTemplates() alone — the common case for any org that has never captured one', async () => {
    const db = makeFakeDb([]);
    const pool = await resolveTemplateCandidates(db, 'org-with-nothing');
    const codeOnly = listTemplates();
    // No .sort() — this asserts the real claim (order preserved), not just
    // set-equality, which would still pass even if the code tier came back
    // shuffled.
    expect(pool.map((t) => t.id)).toEqual(codeOnly.map((t) => t.id));
    expect(pool.length).toBe(codeOnly.length);
  });

  it('with one custom template, the pool contains EVERY real code template PLUS the custom one, code tier first — additive, not a replacement', async () => {
    const db = makeFakeDb([REAL_ROW]);
    const pool = await resolveTemplateCandidates(db, 'org-a');
    const codeOnly = listTemplates();
    // Exact prefix/suffix check, not just "contains every id" — proves the
    // custom tier is APPENDED, not interleaved or prepended.
    expect(pool.slice(0, codeOnly.length).map((t) => t.id)).toEqual(codeOnly.map((t) => t.id));
    expect(pool[pool.length - 1].id).toBe('tmpl_1');
    expect(pool.length).toBe(codeOnly.length + 1);
  });

  it('is org-scoped — a different org\'s custom template never enters this org\'s candidate pool', async () => {
    const otherOrgRow = { ...REAL_ROW, id: 'tmpl_2', organizationId: 'org-b', name: 'Org B Template' };
    const db = makeFakeDb([otherOrgRow]);
    const pool = await resolveTemplateCandidates(db, 'org-a');
    expect(pool.map((t) => t.id)).not.toContain('tmpl_2');
  });

  it('a page matching ONLY a custom template (never a code template) classifies as an exact match through the merged pool', async () => {
    const db = makeFakeDb([REAL_ROW]);
    const pool = await resolveTemplateCandidates(db, 'org-a');
    const { classifyAgainstTemplates } = await import('./template-structure-match');
    const result = classifyAgainstTemplates(['hero-feature'], pool);
    expect(result.exactMatches).toEqual(['tmpl_1']);
  });
});

describe('existing code-registry functions are unaffected by this addition', () => {
  it('getTemplate resolves a REAL, already-registered launch-collection template with its real shape intact', () => {
    // 'home' is one of the example brand theme's presets.
    // Falsifiable in a way "getTemplate('fake-id') === null" alone is not:
    // this breaks if anything below this test's own import corrupted the
    // shared in-memory Map, not just if the function signature changed.
    const home = getTemplate('home');
    expect(home).not.toBeNull();
    expect(home?.id).toBe('home');
    expect(home?.documentWrapper).toBe(standardDocumentWrapper);
    expect(Array.isArray(home?.defaultSections)).toBe(true);
    expect((home?.defaultSections.length ?? 0)).toBeGreaterThan(0);
  });

  it('listTemplates/getTemplateCount report the real, full launch-collection count — not corrupted by the new custom-template code below them', () => {
    const all = listTemplates();
    expect(all.length).toBe(getTemplateCount());
    expect(all.length).toBeGreaterThanOrEqual(9);
    expect(all.map((t) => t.id)).toContain('home');
    expect(all.map((t) => t.id)).toContain('default');
  });

  it('getTemplate still returns null (not throw) for an unknown id', () => {
    expect(getTemplate('definitely-not-a-real-id')).toBeNull();
  });
});
