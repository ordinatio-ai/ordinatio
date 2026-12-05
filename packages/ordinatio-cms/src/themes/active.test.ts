import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getActiveTheme, neutralThemeBase, setActiveThemeState } from './active';
import { neutralTheme } from './neutral';
import { getSection, registerSection, themedCss } from '../templates/sections/types';

afterEach(() => {
  setActiveThemeState(neutralThemeBase);
});

describe('active theme holder', () => {
  it('is the template-free neutral base before anything is activated, so a section imported alone can build its stylesheet', () => {
    expect(getActiveTheme()).toBe(neutralThemeBase);
    expect(neutralThemeBase.templates).toEqual([]);
    expect(neutralThemeBase.integrations.bookingWidgetBaseUrl).toBeUndefined();
    expect(neutralTheme.palette).toBe(neutralThemeBase.palette);
    expect(neutralTheme.templates.map(t => t.id)).toEqual(['default', 'hub', 'spoke-article']);
  });

  it('a themed stylesheet registered before a theme change is resolved against the theme active when it is read', () => {
    registerSection(
      { id: 'active-test-section', name: 'T', description: 'T', category: 'content', expectedDataSource: 'static', requiredProps: [], optionalProps: [] },
      () => '',
      themedCss(({ brand }) => `.x { color: ${brand}; }`),
    );
    const registration = getSection('active-test-section')!;
    expect(registration.css).toBe(`.x { color: ${neutralTheme.palette.brand}; }`);

    setActiveThemeState({ ...neutralTheme, palette: { brand: '#abcdef' } });

    expect(registration.css).toBe('.x { color: #abcdef; }');
  });

  it('themedCss builds once per palette and rebuilds when the palette changes', () => {
    let builds = 0;
    const css = themedCss(({ brand }) => {
      builds += 1;
      return brand;
    });
    const first = { brand: '#111111' };
    const second = { brand: '#222222' };

    expect(css(first)).toBe('#111111');
    expect(css(first)).toBe('#111111');
    expect(builds).toBe(1);
    expect(css(second)).toBe('#222222');
    expect(css(first)).toBe('#111111');
    expect(builds).toBe(3);
  });
});

// The `variations` subpath is imported by browser components, so every file
// it reaches at runtime ships to the browser. The list is exact on purpose:
// a new entry is a decision to send that file to every visitor.
describe('the browser-safe variations entry reaches only its known files', () => {
  const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');

  function runtimeSpecifiers(file: string): string[] {
    const source = readFileSync(file, 'utf8');
    const found: string[] = [];
    const patterns = [
      /\b(?:import|export)\s+(?!type\b)[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g,
      /\bimport\s*['"]([^'"]+)['"]/g,
      /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    ];
    for (const pattern of patterns) {
      for (const match of source.matchAll(pattern)) {
        found.push(match[1]);
      }
    }
    return found;
  }

  function resolveRelative(from: string, specifier: string): string {
    const base = resolve(dirname(from), specifier.replace(/\.m?js$/, ''));
    const candidates = [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')];
    const hit = candidates.find(path => existsSync(path));
    if (!hit) {
      throw new Error(`cannot resolve import "${specifier}" in ${from}`);
    }
    return hit;
  }

  function reach(entry: string): { files: string[]; packages: string[] } {
    const files = new Set<string>();
    const packages = new Set<string>();
    const queue = [entry];
    while (queue.length > 0) {
      const file = queue.pop()!;
      if (files.has(file)) continue;
      files.add(file);
      for (const specifier of runtimeSpecifiers(file)) {
        if (specifier.startsWith('.')) {
          queue.push(resolveRelative(file, specifier));
        } else {
          packages.add(specifier);
        }
      }
    }
    return {
      files: [...files].map(file => file.slice(SRC.length + 1)).sort(),
      packages: [...packages].sort(),
    };
  }

  it('reaches exactly these files and no npm package', () => {
    const { files, packages } = reach(join(SRC, 'variations', 'client.ts'));

    expect(files).toEqual([
      'assets/asset-types.ts',
      'storage/as-storage.ts',
      'templates/custom-template-defaults.ts',
      'templates/look-words.ts',
      'templates/sections/types.ts',
      'templates/theme.ts',
      'themes/active.ts',
      'variations/client.ts',
      'variations/master-view.ts',
      'variations/page-assembly.ts',
      'variations/variation-id-card.ts',
      'variations/variation-naming.ts',
    ]);
    expect(packages).toEqual([]);
  });
});
