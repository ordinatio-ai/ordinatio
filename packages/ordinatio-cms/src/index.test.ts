// ===========================================
// @ordinatio/cms — PACKAGE EXPORT SURFACE CONTRACT
// ===========================================
// No vi.mock — imports the real package. Regression guard: index.ts once
// silently dropped `collectCSS` from its export line, breaking every
// section iframe preview app-wide (Jul 9 incident) undetected by any
// test, because every consumer test mocks '@ordinatio/cms' wholesale.
// This test would have caught it: deleting `collectCSS` from the export
// list in index.ts breaks this file on import.
// ===========================================

import { describe, it, expect } from 'vitest';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as CMS from './index';

describe('@ordinatio/cms package export surface', () => {
  it('exports everything apps/web/src/app/api/cms/preview/section/route.ts depends on', () => {
    expect(typeof CMS.getSection).toBe('function');
    expect(typeof CMS.collectCSS).toBe('function');
    expect(typeof CMS.cmsError).toBe('function');
    expect(typeof CMS.DEFAULT_THEME.colors.primary).toBe('string');
  });

  it('collectCSS returns real, non-empty CSS for a registered section type (not a stub)', () => {
    const sections = CMS.listSections();
    expect(sections.length).toBeGreaterThan(0);
    const css = CMS.collectCSS([sections[0].id]);
    expect(typeof css).toBe('string');
    expect(css.length).toBeGreaterThan(0);
  });

  it('exports the SSG error registry and the PageSlot type Task #2 consumers build against', () => {
    expect(CMS.SSG_ERRORS.CMS_238.code).toBe('CMS_238');
    expect(CMS.SSG_ERRORS.CMS_238.function).toBe('fetchGlobalSections');
    // Type-level pin: the annotation below is stripped by vitest and the
    // package tsconfig EXCLUDES tests from `tsc --noEmit` — the enforcer is
    // the compile-this-file test at the bottom of this suite, which runs
    // tsc against tsconfig.barrel-check.json wherever the tests run.
    const slot: CMS.PageSlot = { name: 'footer', component: 'footer', data: null, props: null, sortOrder: 0 };
    expect(slot.sortOrder).toBe(0);
  });

  it('SSG builder entry points REQUIRE the org scope — Function.length counts params before the first default', () => {
    // A reintroduced `organizationId = ''` default drops the count:
    // buildPageData 3→2, buildSiteIndex 2→1 (probe-verified under vitest).
    // buildPreviewPageData carries its scope ON THE VIEW ROW instead — its
    // enforcer is preview.test.ts's two-scope assertion, deliberately not an
    // arity pin (a re-added defaulted third param would leave its length at
    // 2 either way, so a pin here would be a false guarantee).
    expect(CMS.buildPageData.length).toBe(3);
    expect(CMS.buildSiteIndex.length).toBe(2);
  });

  // Mutation testing copies the package into a sandbox whose links the compiler
  // cannot be launched through; its own type checker covers every mutant there.
  it.skipIf(import.meta.url.includes('.stryker-tmp'))('this file typechecks — the type-only export pins above are compiler-enforced wherever tests run', () => {
    // vitest strips type annotations unchecked and the package tsconfig
    // excludes tests from `tsc --noEmit`, so a deleted type export (e.g.
    // PageSlot) would otherwise break nothing that runs. This test IS the
    // durable enforcer: it compiles this file for real. Pre-existing
    // template-layer errors are tracked debt (CMS-8) and filtered — only
    // errors outside src/templates/ fail the pin.
    const packageRoot = fileURLToPath(new URL('..', import.meta.url));
    let output = '';
    let compilerRan = true;
    try {
      execSync('npx tsc -p tsconfig.barrel-check.json --noEmit --pretty false', {
        cwd: packageRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      const e = error as { stdout?: string; stderr?: string };
      output = `${e.stdout ?? ''}${e.stderr ?? ''}`;
      // A failure without any TS diagnostic means the compiler never ran
      // (missing binary, spawn failure) — that must fail the pin too, or
      // "compiler unavailable" would read as "compiled clean".
      compilerRan = output.includes('error TS');
    }
    expect(compilerRan, `tsc did not run — raw output: ${output}`).toBe(true);
    // With --pretty false every diagnostic line starts with the file path
    // relative to cwd (packageRoot) — anchor the CMS-8 exemption to that
    // prefix. An unanchored substring match would also exempt a NON-template
    // error whose message merely mentions src/templates/.
    const errorLines = output.split('\n').filter(line => line.includes('error TS'));
    const exempted = errorLines.filter(line => line.startsWith('src/templates/'));
    const relevant = errorLines.filter(line => !line.startsWith('src/templates/'));
    expect(relevant).toEqual([]);
    // Ratchet on the exempted debt (CMS-8): the template-layer error count
    // may only shrink. If this fails high, new template-layer errors were
    // added under the exemption — fix them, don't raise the cap.
    expect(
      exempted.length,
      `CMS-8 exempted template-layer error count grew:\n${exempted.join('\n')}`
    ).toBeLessThanOrEqual(10);
  }, 60_000);
});
