// Holds which theme is active. Browser-safe code reaches this file through
// the section registry, so it must stay a leaf: importing a theme that
// carries templates would pull the template registry and the whole error
// catalogue into client bundles.

import { DEFAULT_THEME } from '../templates/theme';
import type { CmsTheme } from './types';

/**
 * The engine's brand-free values with no templates. Active until a theme is
 * activated, so a section file imported on its own still has a palette to
 * build its stylesheet from.
 */
export const neutralThemeBase: CmsTheme = {
  id: 'neutral',
  name: 'Neutral',
  palette: { brand: DEFAULT_THEME.colors.primary },
  baseTheme: DEFAULT_THEME,
  templates: [],
  integrations: {},
  sectionDefaults: {},
};

let activeTheme: CmsTheme = neutralThemeBase;

/** The theme set by activateTheme(); before any activation, neutralThemeBase. */
export function getActiveTheme(): CmsTheme {
  return activeTheme;
}

/** Internal: activateTheme() is the public way to switch themes. */
export function setActiveThemeState(theme: CmsTheme): void {
  activeTheme = theme;
}
