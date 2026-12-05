// ===========================================
// CMS TEMPLATES — THEME ENGINE
// ===========================================
// Resolves theme configuration from three layers:
// 1. Template defaults (shipped baseline)
// 2. Brand guide visual (org-wide brand)
// 3. CmsView.metadata.theme (per-page overrides)
// Generates CSS custom properties for rendering.
// ===========================================

import type { ThemeConfig, ThemeColors, ThemeTypography, ThemeSpacing, ThemeEffects, ResolvedTheme } from './types';

// ----- Default Theme -----

// The engine's own neutral theme values: what a section renders with when no
// theme or template supplies anything. Deliberately carries no site's brand.
export const DEFAULT_THEME: ThemeConfig = {
  colors: {
    primary: '#1a1a2e',
    secondary: '#16213e',
    accent: '#e94560',
    background: '#ffffff',
    surface: '#f8f9fa',
    text: '#1a1a2e',
    textMuted: '#6c757d',
  },
  typography: {
    headingFont: 'Inter',
    bodyFont: 'Inter',
    baseSize: '16px',
    scale: 1.25,
  },
  spacing: {
    sectionPadding: 'clamp(3rem, 8vw, 6rem)',
    containerMax: '1200px',
    borderRadius: '8px',
  },
  effects: {
    frosted: false,
    parallax: true,
    scrollReveal: true,
  },
};

// ----- Theme Resolution -----

/**
 * Deep-merge two theme layers. Later values win.
 */
function mergeThemeLayer(base: ThemeConfig, override: Partial<ThemeConfig>): ThemeConfig {
  return {
    colors: { ...base.colors, ...(override.colors ?? {}) } as ThemeColors,
    typography: { ...base.typography, ...(override.typography ?? {}) } as ThemeTypography,
    spacing: { ...base.spacing, ...(override.spacing ?? {}) } as ThemeSpacing,
    effects: { ...base.effects, ...(override.effects ?? {}) } as ThemeEffects,
  };
}

/**
 * Map brand guide visual fields into a ThemeConfig partial.
 */
function brandVisualToTheme(brandVisual?: {
  primaryColor?: string;
  secondaryColors?: string[];
  typography?: string;
}): Partial<ThemeConfig> {
  if (!brandVisual) return {};

  const result: Partial<ThemeConfig> = {};

  const colors: Partial<ThemeColors> = {};
  if (brandVisual.primaryColor) {
    colors.primary = brandVisual.primaryColor;
    colors.text = brandVisual.primaryColor;
  }
  if (brandVisual.secondaryColors?.[0]) {
    colors.secondary = brandVisual.secondaryColors[0];
  }
  if (brandVisual.secondaryColors?.[1]) {
    colors.accent = brandVisual.secondaryColors[1];
  }
  if (Object.keys(colors).length > 0) {
    result.colors = colors as ThemeColors;
  }

  // Only use typography if it looks like a valid font name (no sentences/descriptions)
  if (brandVisual.typography && brandVisual.typography.length < 40 && !brandVisual.typography.includes(' is ')) {
    result.typography = {
      headingFont: brandVisual.typography,
      bodyFont: brandVisual.typography,
    } as ThemeTypography;
  }

  return result;
}

/**
 * Resolve theme from three layers (later wins):
 * 1. Template defaults
 * 2. Brand guide visual
 * 3. Per-page overrides (from CmsView.metadata.theme)
 */
export function resolveTheme(
  templateTheme: ThemeConfig,
  brandVisual?: { primaryColor?: string; secondaryColors?: string[]; typography?: string },
  pageOverrides?: Partial<ThemeConfig>,
): ResolvedTheme {
  let merged = templateTheme;
  merged = mergeThemeLayer(merged, brandVisualToTheme(brandVisual));
  if (pageOverrides) {
    merged = mergeThemeLayer(merged, pageOverrides);
  }

  const cssCustomProperties = generateCSSCustomProperties(merged);
  const fontFaces = generateFontFaces(merged.typography);
  const typeScale = generateTypeScale(merged.typography);

  return {
    ...merged,
    cssCustomProperties,
    fontFaces,
    typeScale,
  };
}

// ----- CSS Generation -----

/**
 * Generate CSS custom properties from a resolved theme.
 */
// These values are written into the page's <style> block, and a page's theme
// overrides come from stored data, so each is held to the shape of its kind:
// a value that cannot close a rule or the style element, or it is replaced by
// the default's.
const COLOUR = /^(#[0-9a-f]{3,8}|[a-z]+|(rgb|rgba|hsl|hsla)\([0-9.,%/ ]+\))$/i;
const LENGTH = /^[0-9a-z.%(),+*/ -]{1,80}$/i;
const FONT = /^[A-Za-z0-9 _-]{1,60}$/;
const keep = (value: unknown, shape: RegExp, fallback: string): string => (typeof value === 'string' && shape.test(value.trim()) ? value : fallback);

function guardTheme(theme: ThemeConfig): ThemeConfig {
  const d = DEFAULT_THEME;
  return {
    ...theme,
    colors: Object.fromEntries(Object.entries(d.colors).map(([name, fallback]) => [name, keep((theme.colors as unknown as Record<string, unknown>)[name], COLOUR, fallback)])) as unknown as ThemeConfig['colors'],
    typography: {
      ...theme.typography,
      headingFont: keep(theme.typography.headingFont, FONT, d.typography.headingFont),
      bodyFont: keep(theme.typography.bodyFont, FONT, d.typography.bodyFont),
      baseSize: keep(theme.typography.baseSize, LENGTH, d.typography.baseSize),
      scale: typeof theme.typography.scale === 'number' && Number.isFinite(theme.typography.scale) ? theme.typography.scale : d.typography.scale,
    },
    spacing: {
      sectionPadding: keep(theme.spacing.sectionPadding, LENGTH, d.spacing.sectionPadding),
      containerMax: keep(theme.spacing.containerMax, LENGTH, d.spacing.containerMax),
      borderRadius: keep(theme.spacing.borderRadius, LENGTH, d.spacing.borderRadius),
    },
  };
}

export function generateCSSCustomProperties(rawTheme: ThemeConfig): string {
  const { colors, typography, spacing, effects } = guardTheme(rawTheme);
  const lines = [
    `--color-primary: ${colors.primary};`,
    `--color-secondary: ${colors.secondary};`,
    `--color-accent: ${colors.accent};`,
    `--color-bg: ${colors.background};`,
    `--color-surface: ${colors.surface};`,
    `--color-text: ${colors.text};`,
    `--color-text-muted: ${colors.textMuted};`,
    '',
    `--font-heading: '${typography.headingFont}', system-ui, sans-serif;`,
    `--font-body: '${typography.bodyFont}', system-ui, sans-serif;`,
    `--font-base: ${typography.baseSize};`,
    `--type-scale: ${typography.scale};`,
    '',
    `--section-padding: ${spacing.sectionPadding};`,
    `--container-max: ${spacing.containerMax};`,
    `--radius: ${spacing.borderRadius};`,
    '',
    `--frosted-blur: ${effects.frosted ? '20px' : '0px'};`,
    `--frosted-opacity: ${effects.frosted ? '0.15' : '1'};`,
  ];
  return lines.join('\n  ');
}

/**
 * Generate @font-face or Google Fonts import for heading + body fonts.
 */
export function generateFontFaces(rawTypography: ThemeTypography): string {
  const typography = guardTheme({ ...DEFAULT_THEME, typography: rawTypography }).typography;
  const fonts = new Set([typography.headingFont, typography.bodyFont]);
  const families = [...fonts].map(f => f.replace(/ /g, '+')).join('&family=');
  const weights = '400;500;600;700';
  return `@import url('https://fonts.googleapis.com/css2?family=${families}:wght@${weights}&display=swap');`;
}

/**
 * Generate responsive type scale CSS custom properties.
 * Uses clamp() for smooth scaling between mobile and desktop.
 */
export function generateTypeScale(rawTypography: ThemeTypography): string {
  const { scale } = guardTheme({ ...DEFAULT_THEME, typography: rawTypography }).typography;
  // Type steps: -1 (small), 0 (body), 1 (h6), 2 (h5), 3 (h4), 4 (h3), 5 (h2), 6 (h1)
  const steps = [
    { name: 'small', power: -1 },
    { name: 'body', power: 0 },
    { name: 'h6', power: 1 },
    { name: 'h5', power: 2 },
    { name: 'h4', power: 3 },
    { name: 'h3', power: 4 },
    { name: 'h2', power: 5 },
    { name: 'h1', power: 6 },
  ];

  return steps.map(({ name, power }) => {
    const multiplier = Math.pow(scale, power);
    const minRem = (multiplier * 0.875).toFixed(3);
    const maxRem = (multiplier * 1).toFixed(3);
    const featureVw = (multiplier * 0.25).toFixed(3);
    return `--type-${name}: clamp(${minRem}rem, ${featureVw}vw + 0.5rem, ${maxRem}rem);`;
  }).join('\n  ');
}
