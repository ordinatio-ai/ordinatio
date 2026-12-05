import { describe, it, expect } from 'vitest';
import {
  cmsError,
  hasCmsRef,
  extractCmsRef,
  CMS_ERRORS,
  SCHEMA_ERRORS,
  ARTIFACT_ERRORS,
  VERIFICATION_ERRORS,
  PRESET_ERRORS,
  ASSET_ERRORS,
  ROUTE_ERRORS,
  VIEW_ROUTE_ERRORS,
  VARIATION_ROUTE_ERRORS,
  ASSET_ROUTE_ERRORS,
  PUBLIC_ROUTE_ERRORS,
  DEPENDENCY_ERRORS,
  FAQ_ROUTE_ERRORS,
} from './errors';

describe('cmsError', () => {
  it('builds a CODE-TIMESTAMP ref at second granularity (NOT proven unique — same-second calls collide)', () => {
    // Honest naming (Wave-5 audit F3): the ref format is CMS_XXX-YYYYMMDDTHHMMSS
    // — SECOND granularity, so two builds in the same second produce the SAME
    // ref. This proves FORMAT, not uniqueness. Where per-event distinctness
    // matters (the slots-route 500 refs) the code mints millisecond-granularity
    // refs via view-route-guards.errorRef instead. If real uniqueness is ever
    // needed here, the builder must add ms/a counter — and THIS test's name
    // would then be a lie, so it deliberately says what it actually proves.
    const result = cmsError('CMS_100');
    expect(result.code).toBe('CMS_100');
    expect(result.ref).toMatch(/^CMS_100-\d{8}T\d{6}$/);
    expect(result.module).toBe('CMS');
    expect(result.timestamp).toBeTruthy();
  });

  it('two refs built from the same code SHARE a prefix (documenting the second-granularity collision, not asserting uniqueness)', () => {
    const a = cmsError('CMS_100');
    const b = cmsError('CMS_100');
    // Both are CMS_100-<second-stamp>. We do NOT assert a.ref !== b.ref: within
    // a second they are equal by construction, and a flaky "unique" assertion
    // that only passes on a second boundary is exactly the false confidence
    // the rename fixes.
    expect(a.ref.startsWith('CMS_100-')).toBe(true);
    expect(b.ref.startsWith('CMS_100-')).toBe(true);
  });

  it('includes description, severity, and diagnosis from registry', () => {
    const result = cmsError('CMS_100');
    expect(result.description).toBe('Failed to create schema type.');
    expect(result.severity).toBe('error'); // canonical vocabulary — registry 'high' maps to canonical 'error'
    expect(result.recoverable).toBe(true);
    expect(result.diagnosis).toEqual([
      'Check DB connectivity — Verify DATABASE_URL is reachable',
      'Check schema — Run pnpm db:push to ensure CmsSchemaType table exists',
    ]);
  });

  it('CMS_238 diagnosis is flat strings — {step,check} objects must never reach ModuleError.diagnosis', () => {
    const result = cmsError('CMS_238');
    expect(result.diagnosis.every(d => typeof d === 'string')).toBe(true);
    expect(result.diagnosis[0]).toBe(
      'Read the underlying Prisma error — context.error — connection refused / relation does not exist / permission denied'
    );
  });

  it('includes context when provided', () => {
    const result = cmsError('CMS_120', { artifactId: 'abc', slug: 'test' });
    expect(result.context).toEqual({ artifactId: 'abc', slug: 'test' });
  });

  it('handles unknown error codes gracefully', () => {
    const result = cmsError('CMS_999');
    expect(result.code).toBe('CMS_999');
    expect(result.description).toContain('Unknown');
    expect(result.severity).toBe('error');
  });

  it('defaults context to empty object', () => {
    const result = cmsError('CMS_100');
    expect(result.context).toEqual({});
  });
});

describe('CMS_ERRORS registry', () => {
  it('has the exact schema error key set (CMS_100-CMS_111) with real registry content', () => {
    // Exact key set: an emptied or bloated registry fails; toBeDefined would not.
    expect(Object.keys(SCHEMA_ERRORS).sort()).toEqual([
      'CMS_100', 'CMS_101', 'CMS_102', 'CMS_103', 'CMS_104',
      'CMS_105', 'CMS_106', 'CMS_107', 'CMS_110', 'CMS_111',
    ]);
    expect(CMS_ERRORS.CMS_100.function).toBe('createSchemaType');
    expect(CMS_ERRORS.CMS_100.file).toBe('schema/schema-mutations.ts');
    expect(CMS_ERRORS.CMS_101.description).toBe('Schema type slug already exists.');
  });

  it('has the exact artifact error key set (CMS_120-CMS_156) with real registry content', () => {
    expect(Object.keys(ARTIFACT_ERRORS).sort()).toEqual([
      'CMS_120', 'CMS_121', 'CMS_122', 'CMS_123', 'CMS_124', 'CMS_125', 'CMS_126',
      'CMS_131', 'CMS_132', 'CMS_133',
      'CMS_150', 'CMS_151', 'CMS_152', 'CMS_153', 'CMS_154', 'CMS_155', 'CMS_156',
    ]);
    expect(CMS_ERRORS.CMS_120.function).toBe('createArtifact');
    expect(CMS_ERRORS.CMS_120.file).toBe('artifacts/artifact-mutations.ts');
    expect(CMS_ERRORS.CMS_121.description).toBe('Content slug already exists for this content type in this organization.');
    // One code per failure mode: refusals and not-founds are distinct from
    // the infra wraps that share their functions.
    expect(CMS_ERRORS.CMS_126.description).toBe('Cannot publish deprecated content.');
    expect(CMS_ERRORS.CMS_154.function).toBe('getVersion');
    expect(CMS_ERRORS.CMS_154.description).toBe('Failed to fetch content version.');
    expect(CMS_ERRORS.CMS_155.description).toBe('Content not found under the caller organization for a version operation.');
    // W6A: CMS_156 generalized from "Cannot rollback deprecated content" to
    // the shared refuseStatuses precondition (createVersion's in-tx status
    // guard); rollbackToVersion is today's only caller but not the only path.
    expect(CMS_ERRORS.CMS_156.function).toBe('createVersion (via options.refuseStatuses)');
    expect(CMS_ERRORS.CMS_156.description).toContain('refused status');
    expect(CMS_ERRORS.CMS_156.description).toContain('refuseStatuses');
    expect(CMS_ERRORS.CMS_156.description).toContain('DEPRECATED');
  });

  it('has the exact asset error key set (CMS_160-CMS_163) with real registry content', () => {
    expect(Object.keys(ASSET_ERRORS).sort()).toEqual(['CMS_160', 'CMS_161', 'CMS_162', 'CMS_163']);
    expect(CMS_ERRORS.CMS_160.function).toBe('updateAssetMetadata');
    expect(CMS_ERRORS.CMS_160.file).toBe('assets/asset-mutations.ts');
    expect(CMS_ERRORS.CMS_160.description).toBe('Asset not found under the caller organization.');
    expect(CMS_ERRORS.CMS_161.description).toBe('Failed to register asset.');
    expect(CMS_ERRORS.CMS_162.description).toBe('Failed to update asset metadata.');
    expect(CMS_ERRORS.CMS_163.description).toBe('Failed to delete asset.');
  });

  describe('hasCmsRef — anchored ref dispatch', () => {
    it('matches only the error that IS the coded throw, never a wrapper embedding it', () => {
      const direct = new Error('[CMS_155-20260718T000000] Content not found under the caller organization for a version operation.');
      const wrapped = new Error('[CMS_153-20260718T000001] Failed to rollback to version.: [CMS_155-20260718T000000] ...');
      expect(hasCmsRef(direct, 'CMS_155')).toBe(true);
      expect(hasCmsRef(wrapped, 'CMS_155')).toBe(false); // includes() would say true — the mis-route this helper kills
      expect(hasCmsRef(wrapped, 'CMS_153')).toBe(true);
    });

    it('is false for non-Errors and unrelated codes', () => {
      expect(hasCmsRef('CMS_155 as a string', 'CMS_155')).toBe(false);
      expect(hasCmsRef(new Error('plain failure'), 'CMS_155')).toBe(false);
      expect(hasCmsRef(null, 'CMS_155')).toBe(false);
    });
  });

  it('has the exact verification error key set (CMS_200-CMS_221) with real registry content', () => {
    expect(Object.keys(VERIFICATION_ERRORS).sort()).toEqual([
      'CMS_200', 'CMS_201', 'CMS_206', 'CMS_207', 'CMS_208',
      'CMS_209', 'CMS_210', 'CMS_219', 'CMS_220', 'CMS_221',
    ]);
    expect(CMS_ERRORS.CMS_200.function).toBe('transition');
    expect(CMS_ERRORS.CMS_200.description).toBe('Invalid verification state transition.');
    expect(CMS_ERRORS.CMS_201.description).toBe('Unknown verification state.');
  });

  it('has the exact preset error key set (CMS_230-CMS_237 and the variation list code) with real registry content', () => {
    expect(Object.keys(PRESET_ERRORS).sort()).toEqual([
      'CMS_230', 'CMS_231', 'CMS_232', 'CMS_233',
      'CMS_234', 'CMS_235', 'CMS_236', 'CMS_237',
      'CMS_VARIATION_LIST',
    ]);
    expect(CMS_ERRORS.CMS_VARIATION_LIST.function).toBe('listVariations');
    expect(CMS_ERRORS.CMS_230.description).toBe(
      'Section preset not found or does not belong to this organization'
    );
  });

  it('has both SSG errors (CMS_238, CMS_239) with real registry content', () => {
    expect(CMS_ERRORS.CMS_238.function).toBe('fetchGlobalSections');
    expect(CMS_ERRORS.CMS_238.file).toBe('src/ssg/global-sections.ts');
    expect(CMS_ERRORS.CMS_239.function).toBe('buildPageData / buildSiteIndex');
    expect(CMS_ERRORS.CMS_239.description).toBe('SSG build query failed.');
  });

  it('has all six page-template errors (CMS_240-CMS_245) — enumerated per Rule 16', () => {
    // Every page-template response code routes through cmsError() and must
    // resolve from the registry — an unregistered code falls back to
    // "Unknown" and loses its diagnosis (the pre-2026-07-13 state).
    // One code per failure mode, one real path per file field: CMS_244 is
    // route.ts GET/POST only; the [id] DELETE 500 is CMS_243. CMS_240-242
    // get the same real-content assertions as 243-245 — presence alone
    // passes with a hollowed-out entry (Rule 16).
    expect(CMS_ERRORS.CMS_240.function).toBe('POST');
    expect(CMS_ERRORS.CMS_240.file).toBe('apps/web/src/app/api/cms/page-templates/route.ts');
    expect(CMS_ERRORS.CMS_240.description).toContain('404');
    expect(CMS_ERRORS.CMS_241.function).toBe('POST');
    expect(CMS_ERRORS.CMS_241.description).toContain('zero slots');
    expect(CMS_ERRORS.CMS_242.function).toBe('DELETE');
    expect(CMS_ERRORS.CMS_242.file).toBe('apps/web/src/app/api/cms/page-templates/[id]/route.ts');
    expect(CMS_ERRORS.CMS_242.description).toContain('404');
    expect(CMS_ERRORS.CMS_244.function).toBe('GET / POST');
    expect(CMS_ERRORS.CMS_243.file).toBe('apps/web/src/app/api/cms/page-templates/[id]/route.ts');
    expect(CMS_ERRORS.CMS_245.description).toContain('409');
  });

  it('has the dependency error (CMS_170) with real registry content', () => {
    expect(Object.keys(DEPENDENCY_ERRORS)).toEqual(['CMS_170']);
    expect(CMS_ERRORS.CMS_170.file).toBe('src/dependencies/dependency-mutations.ts');
    expect(CMS_ERRORS.CMS_170.function).toBe('refreshDependencies');
    expect(CMS_ERRORS.CMS_170.description).toContain('rolled back');
  });

  it('extractCmsRef returns the leading ref and refuses embedded ones', () => {
    const err = cmsError('CMS_121');
    const thrown = new Error(`[${err.ref}] ${err.description}`);
    expect(extractCmsRef(thrown)).toBe(err.ref);
    expect(extractCmsRef(thrown)).toMatch(/^CMS_121-\d{8}T\d{6}$/);
    // A wrapped error whose text merely EMBEDS a ref must not match —
    // same anchoring rule as hasCmsRef.
    const wrapped = new Error(`Failed: [${err.ref}] inner`);
    expect(extractCmsRef(wrapped)).toBeNull();
    expect(extractCmsRef(new Error('no ref here'))).toBeNull();
    expect(extractCmsRef('not an error')).toBeNull();
  });

  it('has the exact route error key set, split by route family across ROUTE_ERRORS / VIEW_ROUTE_ERRORS / VARIATION_ROUTE_ERRORS / ASSET_ROUTE_ERRORS / PUBLIC_ROUTE_ERRORS — enumerated per Rule 16', () => {
    // Split across two independent lines of work that both extracted pieces
    // of the original route-errors.ts by route-family grouping — reconciled
    // during the cms-window → main merge (2026-07-28): the views/slots
    // family + the Rule-8-migrated CMS_VIEW_* literal codes live in
    // VIEW_ROUTE_ERRORS, the Section Variations live-linking family lives in
    // VARIATION_ROUTE_ERRORS, the asset-serve family lives in
    // ASSET_ROUTE_ERRORS, and the public-serving family lives in
    // PUBLIC_ROUTE_ERRORS. The merged CMS_ERRORS registry (asserted
    // throughout this file) is unaffected by which file a code physically
    // lives in.
    expect(Object.keys(ROUTE_ERRORS).sort()).toEqual([
      'CMS_248', 'CMS_249', 'CMS_250',
      'CMS_251', 'CMS_252', 'CMS_253', 'CMS_254', 'CMS_255',
      'CMS_260', 'CMS_261', 'CMS_271', 'CMS_272', 'CMS_273',
    ]);
    expect(Object.keys(VIEW_ROUTE_ERRORS).sort()).toEqual([
      'CMS_246', 'CMS_256', 'CMS_257', 'CMS_258', 'CMS_259', 'CMS_279',
      'CMS_SLOT_LINKED_WRITE_REFUSED',
      'CMS_VIEW_ACTION', 'CMS_VIEW_ASSET_PUBLISH_FAILED', 'CMS_VIEW_CREATE', 'CMS_VIEW_EMPTY_UPDATE', 'CMS_VIEW_GET',
      'CMS_VIEW_LIST', 'CMS_VIEW_NOT_FOUND', 'CMS_VIEW_SLOT_NOT_FOUND',
      'CMS_VIEW_TEMPLATE_UNKNOWN', 'CMS_VIEW_UPDATE',
    ]);
    expect(Object.keys(VARIATION_ROUTE_ERRORS).sort()).toEqual([
      'CMS_262', 'CMS_263', 'CMS_264', 'CMS_265', 'CMS_266', 'CMS_267', 'CMS_268',
      'CMS_270',
    ]);
    expect(Object.keys(ASSET_ROUTE_ERRORS).sort()).toEqual(['CMS_247', 'CMS_275', 'CMS_276', 'CMS_372']);
    expect(Object.keys(PUBLIC_ROUTE_ERRORS).sort()).toEqual(['CMS_274', 'CMS_277', 'CMS_278']);
    // CMS_VIEW_* (registry migration): literal-named, matching the exact code
    // packages/ordinatio-cms/src/api/view-detail.ts + packages/ordinatio-cms/src/api/view-update.ts + packages/ordinatio-cms/src/api/view-lifecycle.ts + preview/[id]/route.ts
    // already emit — no numeric slot consumed, same precedent as
    // CMS_VIEW_TEMPLATE_UNKNOWN. views/[id]/route.ts itself is a Rule-1 thin
    // re-export (no handler body of its own) — the file: field names the
    // real emitters a maintainer must actually open, not the re-export shell.
    expect(CMS_ERRORS.CMS_VIEW_NOT_FOUND.file).toBe('packages/ordinatio-cms/src/api/view-detail.ts + packages/ordinatio-cms/src/api/view-update.ts + packages/ordinatio-cms/src/api/view-lifecycle.ts + packages/ordinatio-cms/src/api/slot-support.ts + preview/[id]/route.ts');
    expect(CMS_ERRORS.CMS_VIEW_NOT_FOUND.function).toBe('GET / PATCH / POST');
    expect(CMS_ERRORS.CMS_VIEW_NOT_FOUND.severity).toBe('low');
    expect(CMS_ERRORS.CMS_VIEW_NOT_FOUND.recoverable).toBe(true);
    expect(CMS_ERRORS.CMS_VIEW_NOT_FOUND.description).toContain('404');
    expect(CMS_ERRORS.CMS_VIEW_SLOT_NOT_FOUND.file).toBe('packages/ordinatio-cms/src/api/view-update.ts + packages/ordinatio-cms/src/api/slot-support.ts');
    expect(CMS_ERRORS.CMS_VIEW_SLOT_NOT_FOUND.function).toBe('PATCH / DELETE');
    expect(CMS_ERRORS.CMS_VIEW_SLOT_NOT_FOUND.severity).toBe('low');
    expect(CMS_ERRORS.CMS_VIEW_SLOT_NOT_FOUND.description).toContain('404');
    expect(CMS_ERRORS.CMS_VIEW_EMPTY_UPDATE.function).toBe('PATCH');
    expect(CMS_ERRORS.CMS_VIEW_EMPTY_UPDATE.severity).toBe('low');
    expect(CMS_ERRORS.CMS_VIEW_EMPTY_UPDATE.description).toContain('400');
    expect(CMS_ERRORS.CMS_VIEW_EMPTY_UPDATE.description).toContain('presetId');
    expect(CMS_ERRORS.CMS_VIEW_GET.function).toBe('getView');
    expect(CMS_ERRORS.CMS_VIEW_LIST.function).toBe('listViews');
    expect(CMS_ERRORS.CMS_VIEW_CREATE.function).toBe('createView');
    expect(CMS_ERRORS.CMS_VIEW_GET.severity).toBe('medium');
    expect(CMS_ERRORS.CMS_VIEW_GET.description).toContain('500');
    expect(CMS_ERRORS.CMS_VIEW_UPDATE.function).toBe('PATCH');
    expect(CMS_ERRORS.CMS_VIEW_UPDATE.severity).toBe('medium');
    expect(CMS_ERRORS.CMS_VIEW_UPDATE.description).toContain('500');
    expect(CMS_ERRORS.CMS_VIEW_ACTION.function).toBe('POST');
    expect(CMS_ERRORS.CMS_VIEW_ACTION.severity).toBe('medium');
    expect(CMS_ERRORS.CMS_VIEW_ACTION.description).toContain('500');
    // ASSET_ROUTE_ERRORS / PUBLIC_ROUTE_ERRORS — same per-field rigor as the
    // CMS_VIEW_* block above (both newly wired into the live CMS_ERRORS
    // registry by the cms-window merge, 2026-07-28).
    // file/function for CMS_247 already pinned below (existing block) — only
    // add the fields that block doesn't cover, to avoid a duplicate assertion.
    expect(CMS_ERRORS.CMS_247.severity).toBe('medium');
    expect(CMS_ERRORS.CMS_247.description).toContain('malformed');
    expect(CMS_ERRORS.CMS_275.file).toBe('packages/ordinatio-cms/src/api/assets.ts');
    expect(CMS_ERRORS.CMS_275.function).toBe('uploadAsset');
    expect(CMS_ERRORS.CMS_275.severity).toBe('high');
    expect(CMS_ERRORS.CMS_275.description).toContain('file store');
    expect(CMS_ERRORS.CMS_276.file).toBe('packages/ordinatio-cms/src/api/assets.ts');
    expect(CMS_ERRORS.CMS_276.function).toBe('uploadAsset');
    expect(CMS_ERRORS.CMS_276.severity).toBe('high');
    expect(CMS_ERRORS.CMS_276.description).toContain('orphaned');
    expect(CMS_ERRORS.CMS_274.file).toBe('apps/web/src/app/%5Fpublic/[[...slug]]/route.ts');
    expect(CMS_ERRORS.CMS_274.function).toBe('GET');
    expect(CMS_ERRORS.CMS_274.severity).toBe('medium');
    expect(CMS_ERRORS.CMS_274.description).toContain('500');
    expect(CMS_ERRORS.CMS_277.file).toBe('apps/web/src/app/%5Fpublic/sitemap.xml/route.ts');
    expect(CMS_ERRORS.CMS_277.function).toBe('GET');
    expect(CMS_ERRORS.CMS_277.severity).toBe('medium');
    expect(CMS_ERRORS.CMS_278.file).toBe('apps/web/src/app/%5Fpublic/[[...slug]]/route.ts');
    expect(CMS_ERRORS.CMS_278.function).toBe('GET');
    expect(CMS_ERRORS.CMS_278.severity).toBe('low');
    expect(CMS_ERRORS.CMS_278.description).toContain('400');
    for (const code of ['CMS_247', 'CMS_275', 'CMS_276', 'CMS_372', 'CMS_274', 'CMS_277', 'CMS_278'] as const) {
      expect(CMS_ERRORS[code].diagnosis.length).toBeGreaterThanOrEqual(1);
      for (const d of CMS_ERRORS[code].diagnosis) {
        expect(d.step.length).toBeGreaterThan(0);
        expect(d.check.length).toBeGreaterThan(0);
      }
    }
    for (const code of ['CMS_VIEW_NOT_FOUND', 'CMS_VIEW_SLOT_NOT_FOUND', 'CMS_VIEW_EMPTY_UPDATE', 'CMS_VIEW_GET', 'CMS_VIEW_UPDATE', 'CMS_VIEW_ACTION'] as const) {
      expect(CMS_ERRORS[code].diagnosis.length).toBeGreaterThanOrEqual(1);
      for (const d of CMS_ERRORS[code].diagnosis) {
        expect(d.step.length).toBeGreaterThan(0);
        expect(d.check.length).toBeGreaterThan(0);
      }
    }
    // CMS_271-273 (W11A #41): page-building-by-name. 271 = confirm-don't-guess
    // name-resolution refusal (409, all-or-nothing), 272 = assemble infra 500,
    // 273 = route-already-exists 409.
    expect(CMS_ERRORS.CMS_271.file).toBe('packages/ordinatio-cms/src/api/page-assembly.ts');
    expect(CMS_ERRORS.CMS_271.function).toBe('POST');
    expect(CMS_ERRORS.CMS_271.description).toContain('409');
    expect(CMS_ERRORS.CMS_271.description).toContain('CONFIRM');
    expect(CMS_ERRORS.CMS_272.severity).toBe('medium');
    expect(CMS_ERRORS.CMS_272.description).toContain('500');
    expect(CMS_ERRORS.CMS_273.description).toContain('409');
    // CMS_268 (W10A #40): auto-naming exhaustion — every one of NAMING_MAX_ATTEMPTS
    // "Adjective Animal" draws collided on the name unique index (409, not 500).
    expect(CMS_ERRORS.CMS_268.file).toBe('packages/ordinatio-cms/src/api/variations.ts');
    expect(CMS_ERRORS.CMS_268.function).toBe('createVariation');
    expect(CMS_ERRORS.CMS_268.severity).toBe('low');
    expect(CMS_ERRORS.CMS_268.description).toContain('409');
    expect(CMS_ERRORS.CMS_268.description).toContain('naming');
    // CMS_266/267 (W9A batch-2 remediation): bad-input 400 (split from the
    // CMS_264 infra 500) and the SECTIONS-namespace empty-update 400 (replacing
    // a borrowed CMS_VIEW_ code).
    expect(CMS_ERRORS.CMS_266.function).toBe('createPresetVersion');
    expect(CMS_ERRORS.CMS_266.severity).toBe('low');
    expect(CMS_ERRORS.CMS_266.description).toContain('400');
    expect(CMS_ERRORS.CMS_266.description).toContain('versionProps');
    expect(CMS_ERRORS.CMS_267.file).toBe('packages/ordinatio-cms/src/api/variation-detail.ts');
    expect(CMS_ERRORS.CMS_267.description).toContain('400');
    expect(CMS_ERRORS.CMS_267.description).toContain('empty');
    // CMS_270 (W10B): revert target-version-not-found — a 404 distinct from both
    // CMS_265 (variation-not-found) and CMS_264 (infra 500).
    expect(CMS_ERRORS.CMS_270.file).toBe('packages/ordinatio-cms/src/variations/variation-revert.ts');
    expect(CMS_ERRORS.CMS_270.function).toBe('revertPresetToVersion');
    expect(CMS_ERRORS.CMS_270.severity).toBe('low');
    expect(CMS_ERRORS.CMS_270.description).toContain('404');
    expect(CMS_ERRORS.CMS_270.description).toContain('version');
    expect(CMS_ERRORS.CMS_270.description).toContain('CMS_265');
    // One code per failure mode; file fields point at the emitting route.
    expect(CMS_ERRORS.CMS_246.file).toBe('apps/web/src/app/api/cms/views/route.ts');
    expect(CMS_ERRORS.CMS_246.function).toBe('POST');
    expect(CMS_ERRORS.CMS_246.description).toContain('409');
    expect(CMS_ERRORS.CMS_247.file).toBe('apps/web/src/app/api/cms/assets/[id]/route.ts');
    expect(CMS_ERRORS.CMS_247.function).toBe('GET');
    expect(CMS_ERRORS.CMS_248.file).toBe('packages/ordinatio-cms/src/api/feeds.ts');
    expect(CMS_ERRORS.CMS_249.file).toBe('packages/ordinatio-cms/src/api/ai.ts');
    expect(CMS_ERRORS.CMS_250.file).toBe('packages/ordinatio-cms/src/api/content.ts + content-detail.ts');
    expect(CMS_ERRORS.CMS_250.function).toBe('GET / POST / PATCH');
    expect(CMS_ERRORS.CMS_251.file).toBe('apps/web/src/app/api/cms/knowledge/route.ts + knowledge/[slug]/route.ts');
    expect(CMS_ERRORS.CMS_252.file).toBe('apps/web/src/app/api/cms/reviews/route.ts');
    expect(CMS_ERRORS.CMS_253.file).toBe('apps/web/src/app/api/cms/health/route.ts');
    // The W2 double-mint, resolved: sections (W2B, merged first) keeps
    // CMS_254; templates (W2D, merged last) renumbered to CMS_255.
    expect(CMS_ERRORS.CMS_254.file).toBe('apps/web/src/app/api/cms/sections/route.ts');
    expect(CMS_ERRORS.CMS_254.function).toBe('GET');
    expect(CMS_ERRORS.CMS_255.file).toBe('apps/web/src/app/api/cms/templates/route.ts');
    expect(CMS_ERRORS.CMS_255.function).toBe('GET');
    // Walter's slot codes, renumbered from route-literal strings (W2A
    // deferral closed): refs are still minted in-route (ms granularity).
    expect(CMS_ERRORS.CMS_256.file).toBe('packages/ordinatio-cms/src/api/slot-add.ts');
    expect(CMS_ERRORS.CMS_256.function).toBe('POST');
    expect(CMS_ERRORS.CMS_257.function).toBe('PATCH');
    expect(CMS_ERRORS.CMS_258.function).toBe('DELETE');
    // CMS_259 (W4/W5): the master-lock refusal — a 409 business rule, emitted
    // by the views/[id] slot-props PATCH + lifecycle POST and the slots
    // add/reorder/delete routes. Fully enumerated (Rule 16) — the standards
    // doc flags this file's history of existence-only assertions letting a
    // mis-registered code pass.
    expect(CMS_ERRORS.CMS_259.file).toBe('packages/ordinatio-cms/src/api/view-update.ts + packages/ordinatio-cms/src/api/view-lifecycle.ts + packages/ordinatio-cms/src/api/slot-support.ts');
    expect(CMS_ERRORS.CMS_259.function).toBe('PATCH (slot props) / POST / PATCH / DELETE');
    // A deliberate business-rule refusal, not a failure: low severity,
    // recoverable (the caller is guided to the safe path, nothing is broken).
    expect(CMS_ERRORS.CMS_259.severity).toBe('low');
    expect(CMS_ERRORS.CMS_259.recoverable).toBe(true);
    expect(CMS_ERRORS.CMS_259.description).toContain('409');
    expect(CMS_ERRORS.CMS_259.description).toContain('locked');
    expect(CMS_ERRORS.CMS_259.description).toContain('variation');
    // W6A reword: the lock is a DUAL signal (route === /_guide OR isLocked ===
    // true) and covers lifecycle writes, not just content-mutating ones — the
    // prose must say so, or a reader thinks only /_guide content edits refuse.
    expect(CMS_ERRORS.CMS_259.description).toContain('lifecycle');
    expect(CMS_ERRORS.CMS_259.description).toContain('isLocked');
    // Diagnosis must name the expected-not-a-fault framing, the safe path, AND
    // the dual-signal condition (route OR isLocked), not route alone.
    expect(CMS_ERRORS.CMS_259.diagnosis.length).toBeGreaterThanOrEqual(2);
    const cms259Diag = CMS_ERRORS.CMS_259.diagnosis.map(d => `${d.step} ${d.check}`).join(' ');
    expect(cms259Diag).toMatch(/expected, not a fault/i);
    expect(cms259Diag).toMatch(/variation/i);
    expect(cms259Diag).toMatch(/isLocked === true/);
    // CMS_260/261 (W6A): the agent-proposal infra codes, registered now that
    // proposeNewContent/proposeContentUpdate emit them. Both name the package
    // function, both distinguish their business-rule sibling (CMS_121 / CMS_123).
    expect(CMS_ERRORS.CMS_260.file).toBe('packages/ordinatio-cms/src/agent/agent-proposals.ts');
    expect(CMS_ERRORS.CMS_260.function).toBe('proposeNewContent');
    expect(CMS_ERRORS.CMS_260.severity).toBe('high');
    expect(CMS_ERRORS.CMS_260.description).toContain('CMS_121');
    expect(CMS_ERRORS.CMS_261.file).toBe('packages/ordinatio-cms/src/agent/agent-proposals.ts');
    expect(CMS_ERRORS.CMS_261.function).toBe('proposeContentUpdate');
    expect(CMS_ERRORS.CMS_261.severity).toBe('high');
    expect(CMS_ERRORS.CMS_261.description).toContain('CMS_123');
    // CMS_262/263 (W8A): the Section Variations V2 blast-radius refusals —
    // deliberate 409 business rules (design rule 9), tool-enforced, symmetric
    // edit/delete. Low severity (nothing broken; the caller is guided to
    // re-confirm), and the prose must name the confirm token + the World-A
    // consequence so a reader knows it is a gate, not a fault.
    expect(CMS_ERRORS.CMS_262.file).toBe('packages/ordinatio-cms/src/api/variation-detail.ts');
    expect(CMS_ERRORS.CMS_262.function).toBe('updateVariation');
    expect(CMS_ERRORS.CMS_262.severity).toBe('low');
    expect(CMS_ERRORS.CMS_262.recoverable).toBe(true);
    expect(CMS_ERRORS.CMS_262.description).toContain('409');
    expect(CMS_ERRORS.CMS_262.description).toContain('confirmBlastRadius');
    expect(CMS_ERRORS.CMS_262.description).toContain('World A');
    expect(CMS_ERRORS.CMS_263.file).toBe('packages/ordinatio-cms/src/api/variation-detail.ts');
    expect(CMS_ERRORS.CMS_263.function).toBe('removeVariation');
    expect(CMS_ERRORS.CMS_263.severity).toBe('low');
    expect(CMS_ERRORS.CMS_263.description).toContain('409');
    expect(CMS_ERRORS.CMS_263.description).toContain('confirmBlastRadius');
    expect(CMS_ERRORS.CMS_263.description).toMatch(/inline/i);
    // CMS_264/265 (W8A): the variation version-write engine codes — infra
    // failure vs not-found, kept distinct so the diagnostic never lies about
    // which happened (the createVersion CMS_150/155 lesson).
    expect(CMS_ERRORS.CMS_264.function).toBe('createPresetVersion / inlineAndDeleteVariation');
    expect(CMS_ERRORS.CMS_264.severity).toBe('high');
    expect(CMS_ERRORS.CMS_264.description).toContain('500');
    expect(CMS_ERRORS.CMS_264.description).toContain('P2002');
    expect(CMS_ERRORS.CMS_265.function).toBe('createPresetVersion / inlineAndDeleteVariation');
    expect(CMS_ERRORS.CMS_265.description).toContain('cross-org');
    expect(CMS_ERRORS.CMS_VIEW_TEMPLATE_UNKNOWN.file).toBe('apps/web/src/app/api/cms/views/route.ts');
    expect(CMS_ERRORS.CMS_VIEW_TEMPLATE_UNKNOWN.description).toContain('400');
  });

  it('CMS_246-CMS_270 resolve through cmsError with a real ref and registry description (never the Unknown fallback)', () => {
    for (const code of ['CMS_246', 'CMS_247', 'CMS_248', 'CMS_249', 'CMS_250', 'CMS_251', 'CMS_252', 'CMS_253', 'CMS_254', 'CMS_255', 'CMS_256', 'CMS_257', 'CMS_258', 'CMS_259', 'CMS_260', 'CMS_261', 'CMS_262', 'CMS_263', 'CMS_264', 'CMS_265', 'CMS_266', 'CMS_267', 'CMS_270'] as const) {
      const result = cmsError(code);
      expect(result.ref).toMatch(new RegExp(`^${code}-\\d{8}T\\d{6}$`));
      expect(result.description).toBe(CMS_ERRORS[code].description);
      expect(result.description).not.toContain('Unknown');
    }
  });

  it('the CMS_VIEW_* literal string codes all resolve through cmsError with real registry metadata (never the Unknown fallback)', () => {
    for (const code of ['CMS_VIEW_NOT_FOUND', 'CMS_VIEW_SLOT_NOT_FOUND', 'CMS_VIEW_EMPTY_UPDATE', 'CMS_VIEW_GET', 'CMS_VIEW_UPDATE', 'CMS_VIEW_ACTION'] as const) {
      const result = cmsError(code);
      expect(result.description).toBe(CMS_ERRORS[code].description);
      expect(result.description).not.toContain('Unknown code');
      expect(result.ref).toMatch(new RegExp(`^${code}-\\d{8}T\\d{6}$`));
    }
  });

  it('CMS_275-278 (asset + public route errors, excl. CMS_247 already covered above) resolve through cmsError with a real ref and registry description (never the Unknown fallback)', () => {
    for (const code of ['CMS_275', 'CMS_276', 'CMS_274', 'CMS_277', 'CMS_278'] as const) {
      const result = cmsError(code);
      expect(result.ref).toMatch(new RegExp(`^${code}-\\d{8}T\\d{6}$`));
      expect(result.description).toBe(CMS_ERRORS[code].description);
      expect(result.description).not.toContain('Unknown');
    }
  });

  it('the remaining route-literal string code resolves with registry metadata', () => {
    const result = cmsError('CMS_VIEW_TEMPLATE_UNKNOWN');
    expect(result.description).toBe(CMS_ERRORS.CMS_VIEW_TEMPLATE_UNKNOWN.description);
    expect(result.description).not.toContain('Unknown code');
    expect(CMS_ERRORS.CMS_VIEW_TEMPLATE_UNKNOWN.diagnosis.length).toBeGreaterThanOrEqual(2);
  });

  it('CMS_240-CMS_242 resolve through cmsError with a real ref and registry description (never the Unknown fallback)', () => {
    for (const code of ['CMS_240', 'CMS_241', 'CMS_242'] as const) {
      const result = cmsError(code);
      expect(result.ref).toMatch(new RegExp(`^${code}-\\d{8}T\\d{6}$`));
      expect(result.description).toBe(CMS_ERRORS[code].description);
      expect(result.description).not.toContain('Unknown');
    }
  });

  it('CMS_309-CMS_311 (Task #83 publisher adapter registry) resolve through cmsError with a real ref and registry description (never the Unknown fallback)', () => {
    for (const code of ['CMS_309', 'CMS_310', 'CMS_311'] as const) {
      const result = cmsError(code);
      expect(result.ref).toMatch(new RegExp(`^${code}-\\d{8}T\\d{6}$`));
      expect(result.description).toBe(CMS_ERRORS[code].description);
      expect(result.description).not.toContain('Unknown');
    }
    expect(CMS_ERRORS.CMS_309.description).toBe(
      'Two publisher adapters share the same id — the second registration is refused'
    );
    expect(CMS_ERRORS.CMS_310.description).toBe('Publisher adapter not found in registry');
    expect(CMS_ERRORS.CMS_311.description).toBe(
      'A publisher adapter was registered with an empty id — it would collide with every other empty-id adapter and could never be reliably looked up'
    );
    expect(CMS_ERRORS.CMS_309.diagnosis.length).toBeGreaterThanOrEqual(2);
    expect(CMS_ERRORS.CMS_310.diagnosis.length).toBeGreaterThanOrEqual(2);
    expect(CMS_ERRORS.CMS_311.diagnosis.length).toBeGreaterThanOrEqual(1);
  });

  it('CMS_312-CMS_315 (Task #84 publish engine) resolve through cmsError with a real ref and engine description (never the Unknown fallback)', () => {
    for (const code of ['CMS_312', 'CMS_313', 'CMS_314', 'CMS_315'] as const) {
      const result = cmsError(code);
      expect(result.ref).toMatch(new RegExp(`^${code}-\\d{8}T\\d{6}$`));
      expect(result.description).toBe(CMS_ERRORS[code].description);
      expect(result.description).not.toContain('Unknown');
    }
    expect(CMS_ERRORS.CMS_312.description).toBe(
      'A publish-engine operation was called without organizationId — this engine only implements the Ordinatio-hosted destination, which requires a real tenant'
    );
    expect(CMS_ERRORS.CMS_313.description).toBe(
      'createOrReplacePost was called without PublishContext.route — an Ordinatio-hosted page has no public URL without one'
    );
    expect(CMS_ERRORS.CMS_314.description).toBe(
      'A link or video ContentBlock has a URL with an unsafe scheme (only http/https and site-relative paths are accepted)'
    );
    expect(CMS_ERRORS.CMS_315.description).toBe(
      'deletePost was called for a contentItemId with no matching row in this organization'
    );
    expect(CMS_ERRORS.CMS_312.diagnosis.length).toBeGreaterThanOrEqual(1);
    expect(CMS_ERRORS.CMS_313.diagnosis.length).toBeGreaterThanOrEqual(1);
    expect(CMS_ERRORS.CMS_314.diagnosis.length).toBeGreaterThanOrEqual(1);
    expect(CMS_ERRORS.CMS_315.diagnosis.length).toBeGreaterThanOrEqual(1);
  });

  it('CMS_316-CMS_318 (Task #84 WorldClass remediation cycle 1) resolve through cmsError with a real ref and description (never the Unknown fallback)', () => {
    for (const code of ['CMS_316', 'CMS_317', 'CMS_318'] as const) {
      const result = cmsError(code);
      expect(result.ref).toMatch(new RegExp(`^${code}-\\d{8}T\\d{6}$`));
      expect(result.description).toBe(CMS_ERRORS[code].description);
      expect(result.description).not.toContain('Unknown');
    }
    expect(CMS_ERRORS.CMS_316.description).toBe(
      'A publish-engine operation failed for an unexpected underlying reason (rendering, database, or infra failure) — wrapped into a diagnosable error rather than escaping raw'
    );
    expect(CMS_ERRORS.CMS_317.description).toBe(
      'A ContentBlock in stored content has a type that does not match any of the 4 known variants (text/image/link/video)'
    );
    expect(CMS_ERRORS.CMS_318.description).toBe(
      'This route is already claimed by a different published post in this site — routes must be unique per (organizationId, siteId)'
    );
    expect(CMS_ERRORS.CMS_316.diagnosis.length).toBeGreaterThanOrEqual(1);
    expect(CMS_ERRORS.CMS_317.diagnosis.length).toBeGreaterThanOrEqual(1);
    expect(CMS_ERRORS.CMS_318.diagnosis.length).toBeGreaterThanOrEqual(1);
  });

  it('CMS_319-CMS_328 (Task #85 Publisher API key authentication + HTTP routes) resolve through cmsError with a real ref and description (never the Unknown fallback)', () => {
    const codes = ['CMS_319', 'CMS_320', 'CMS_321', 'CMS_322', 'CMS_323', 'CMS_324', 'CMS_325', 'CMS_326', 'CMS_327', 'CMS_328'] as const;
    for (const code of codes) {
      const result = cmsError(code);
      expect(result.ref).toMatch(new RegExp(`^${code}-\\d{8}T\\d{6}$`));
      expect(result.description).toBe(CMS_ERRORS[code].description);
      expect(result.description).not.toContain('Unknown');
    }
    expect(CMS_ERRORS.CMS_319.description).toBe('The Publisher API request is missing its x-api-key header');
    expect(CMS_ERRORS.CMS_320.description).toBe('The provided Publisher API key is invalid, expired, or disabled');
    expect(CMS_ERRORS.CMS_321.description).toBe(
      'The Publisher API key resolved successfully but its metadata is missing or malformed — organizationId and siteId must both be non-empty strings'
    );
    expect(CMS_ERRORS.CMS_322.description).toBe('The Publisher API key resolves to an organization that is deactivated');
    expect(CMS_ERRORS.CMS_323.description).toBe('The Publisher API key resolves to an organizationId that no longer exists');
    expect(CMS_ERRORS.CMS_324.description).toBe(
      'The Publisher API request failed for an infrastructure reason (not a genuinely invalid key or malformed request)'
    );
    expect(CMS_ERRORS.CMS_325.description).toBe('The Publisher API request body could not be parsed as JSON');
    expect(CMS_ERRORS.CMS_326.description).toBe('The Publisher API request body failed schema validation');
    expect(CMS_ERRORS.CMS_327.description).toBe('This API key is valid but is currently rate-limited by its own per-key request limit');
    expect(CMS_ERRORS.CMS_328.description).toBe('The Publisher API is not enabled for this organization');
    for (const code of codes) {
      expect(CMS_ERRORS[code].diagnosis.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('CMS_330 (Task #87 Web Authoring UI feature-flag gate) resolves through cmsError with a real ref and description, distinct from CMS_328', () => {
    const result = cmsError('CMS_330');
    expect(result.ref).toMatch(/^CMS_330-\d{8}T\d{6}$/);
    expect(result.description).toBe(CMS_ERRORS.CMS_330.description);
    expect(result.description).not.toContain('Unknown');
    expect(CMS_ERRORS.CMS_330.description).toBe('The Web Authoring UI is not enabled for this organization');
    expect(CMS_ERRORS.CMS_330.description).not.toBe(CMS_ERRORS.CMS_328.description);
    expect(CMS_ERRORS.CMS_330.file).toBe('apps/web/src/lib/publisher-dashboard-auth.ts');
    expect(CMS_ERRORS.CMS_330.diagnosis.length).toBeGreaterThanOrEqual(1);
  });

  it('has the exact FAQ route error key set (CMS_331-340 + literal-named 404s) with real registry content — Tasks #111/#112/#115', () => {
    expect(Object.keys(FAQ_ROUTE_ERRORS).sort()).toEqual([
      'CMS_331', 'CMS_332', 'CMS_333', 'CMS_334', 'CMS_335', 'CMS_336', 'CMS_337', 'CMS_338', 'CMS_339', 'CMS_340',
      'CMS_FAQ_NOT_FOUND', 'CMS_FAQ_REORDER_NOT_FOUND', 'CMS_FAQ_UNANSWERED_NOT_FOUND',
    ]);
    expect(CMS_ERRORS.CMS_331.file).toBe('apps/web/src/app/api/cms/faq/route.ts');
    expect(CMS_ERRORS.CMS_331.function).toBe('GET');
    expect(CMS_ERRORS.CMS_332.file).toBe('apps/web/src/app/api/cms/faq/route.ts');
    expect(CMS_ERRORS.CMS_332.function).toBe('POST');
    // CMS_333/334's file fields name the real Rule-1-split emitters
    // (faq-patch.ts/faq-delete.ts), not the thin route.ts re-export shell.
    expect(CMS_ERRORS.CMS_333.file).toBe('apps/web/src/app/api/cms/faq/[id]/faq-patch.ts');
    expect(CMS_ERRORS.CMS_333.function).toBe('PATCH');
    expect(CMS_ERRORS.CMS_334.file).toBe('apps/web/src/app/api/cms/faq/[id]/faq-delete.ts');
    expect(CMS_ERRORS.CMS_334.function).toBe('DELETE');
    expect(CMS_ERRORS.CMS_335.file).toBe('apps/web/src/app/api/cms/faq/reorder/route.ts');
    expect(CMS_ERRORS.CMS_335.function).toBe('PATCH');
    expect(CMS_ERRORS.CMS_336.file).toBe('apps/web/src/app/api/cms/faq/match/call-matcher.ts');
    expect(CMS_ERRORS.CMS_336.severity).toBe('high');
    expect(CMS_ERRORS.CMS_336.description).toContain('never surfaced to the visitor');
    expect(CMS_ERRORS.CMS_337.file).toBe('apps/web/src/app/api/cms/faq/match/route.ts + apps/web/src/app/api/cms/faq/ask/route.ts');
    expect(CMS_ERRORS.CMS_337.severity).toBe('medium');
    expect(CMS_ERRORS.CMS_FAQ_NOT_FOUND.file).toBe('apps/web/src/app/api/cms/faq/[id]/faq-get.ts + faq-patch.ts + faq-delete.ts');
    expect(CMS_ERRORS.CMS_FAQ_NOT_FOUND.severity).toBe('low');
    expect(CMS_ERRORS.CMS_FAQ_NOT_FOUND.description).toContain('404');
    expect(CMS_ERRORS.CMS_FAQ_REORDER_NOT_FOUND.severity).toBe('low');
    expect(CMS_ERRORS.CMS_FAQ_REORDER_NOT_FOUND.description).toContain('404');
  });

  it('has real, distinct CMS_338-340 + CMS_FAQ_UNANSWERED_NOT_FOUND content for the unanswered-questions queue — Task #115', () => {
    expect(CMS_ERRORS.CMS_338.file).toBe('apps/web/src/app/api/cms/faq/_lib/log-unanswered-question.ts');
    expect(CMS_ERRORS.CMS_338.function).toBe('logUnansweredQuestion');
    expect(CMS_ERRORS.CMS_338.description).toContain('NEVER thrown to the caller');
    expect(CMS_ERRORS.CMS_339.file).toBe('apps/web/src/app/api/cms/faq/unanswered/route.ts');
    expect(CMS_ERRORS.CMS_339.function).toBe('GET');
    expect(CMS_ERRORS.CMS_340.file).toBe('apps/web/src/app/api/cms/faq/unanswered/[id]/route.ts');
    expect(CMS_ERRORS.CMS_340.function).toBe('PATCH');
    expect(CMS_ERRORS.CMS_FAQ_UNANSWERED_NOT_FOUND.file).toBe('apps/web/src/app/api/cms/faq/unanswered/[id]/route.ts');
    expect(CMS_ERRORS.CMS_FAQ_UNANSWERED_NOT_FOUND.severity).toBe('low');
    expect(CMS_ERRORS.CMS_FAQ_UNANSWERED_NOT_FOUND.description).toContain('404');
    // Every FAQ code stays distinct — no copy-pasted description left unedited.
    const faqDescriptions = [CMS_ERRORS.CMS_338, CMS_ERRORS.CMS_339, CMS_ERRORS.CMS_340].map((e) => e.description);
    expect(new Set(faqDescriptions).size).toBe(faqDescriptions.length);
  });

  it('all entries have required fields', () => {
    for (const [key, entry] of Object.entries(CMS_ERRORS)) {
      expect(entry.code).toBe(key);
      expect(entry.file).toBeTruthy();
      expect(entry.function).toBeTruthy();
      expect(entry.severity).toBeTruthy();
      expect(typeof entry.recoverable).toBe('boolean');
      expect(entry.description).toBeTruthy();
      expect(Array.isArray(entry.diagnosis)).toBe(true);
    }
  });
});
