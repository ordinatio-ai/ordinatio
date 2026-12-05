// ===========================================
// CMS TEMPLATES — SECTION REGISTRY
// ===========================================
// In-memory registry for section renderers.
// Each section file registers itself with its
// renderer function, metadata, and CSS string.
// ===========================================

import type { SectionRenderer, SectionMeta, SectionRegistration, SectionCategory } from '../types';
import { getActiveTheme } from '../../themes/active';
import type { ThemePalette, ThemedCss } from '../../themes/types';

const sections = new Map<string, SectionRegistration>();

/**
 * Wrap a palette-dependent stylesheet so it is built once per palette. The
 * shared stylesheets run to thousands of lines and are read once per section
 * on every page render; rebuilding them each time would be pure waste.
 */
export function themedCss(build: ThemedCss): ThemedCss {
  let cachedFor: ThemePalette | null = null;
  let cached = '';
  return palette => {
    if (cachedFor !== palette) {
      cached = build(palette);
      cachedFor = palette;
    }
    return cached;
  };
}

/**
 * Register a section renderer with metadata and CSS. Pass a ThemedCss when
 * the stylesheet contains a theme value; it is resolved against whichever
 * theme is active at the moment the CSS is read, so sections can register
 * before a theme is activated.
 */
export function registerSection(
  meta: SectionMeta,
  render: SectionRenderer,
  css: string | ThemedCss,
): void {
  if (sections.has(meta.id)) {
    throw new Error(`Section "${meta.id}" is already registered`);
  }
  sections.set(meta.id, {
    meta,
    render,
    get css() {
      return typeof css === 'function' ? css(getActiveTheme().palette) : css;
    },
  });
}

/**
 * Get a section registration by ID.
 */
export function getSection(id: string): SectionRegistration | null {
  return sections.get(id) ?? null;
}

/**
 * List all registered section metadata.
 */
export function listSections(): SectionMeta[] {
  return [...sections.values()].map(s => s.meta);
}

/**
 * List sections filtered by category.
 */
export function listSectionsByCategory(category: SectionCategory): SectionMeta[] {
  return [...sections.values()]
    .filter(s => s.meta.category === category)
    .map(s => s.meta);
}

/**
 * Collect CSS for a set of section IDs (only used sections).
 */
export function collectCSS(sectionIds: string[]): string {
  const unique = [...new Set(sectionIds)];
  return unique
    .map(id => sections.get(id)?.css ?? '')
    .filter(css => css.length > 0)
    .join('\n\n');
}

/**
 * Get the count of registered sections.
 */
export function getSectionCount(): number {
  return sections.size;
}

