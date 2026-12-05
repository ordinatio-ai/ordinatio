// ===========================================
// CMS TEMPLATES — SHARED TYPES
// ===========================================
// Core interfaces for the template system:
// templates, sections, themes, and rendering.
// ===========================================

import type { SectionTransitionDefaults, SectionTransitionSupport } from './section-transitions/words';

// ----- Theme Configuration -----

export interface ThemeColors {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  textMuted: string;
}

export interface ThemeTypography {
  headingFont: string;
  bodyFont: string;
  /** Base font size, e.g. "16px" */
  baseSize: string;
  /** Type scale ratio, e.g. 1.25 (major third) */
  scale: number;
}

export interface ThemeSpacing {
  /** Section vertical padding, e.g. "clamp(3rem, 8vw, 6rem)" */
  sectionPadding: string;
  /** Max content width, e.g. "1200px" */
  containerMax: string;
  /** Default border radius, e.g. "8px" */
  borderRadius: string;
}

export interface ThemeEffects {
  frosted: boolean;
  parallax: boolean;
  /** Adds the `ocms-reveal` class to sections. The class has no visual effect and no script runs. */
  scrollReveal: boolean;
}

export interface ThemeConfig {
  colors: ThemeColors;
  typography: ThemeTypography;
  spacing: ThemeSpacing;
  effects: ThemeEffects;
}

export interface ResolvedTheme extends ThemeConfig {
  /** Generated CSS custom properties block (content of :root { ... }) */
  cssCustomProperties: string;
  /** Generated @font-face declarations (if using Google Fonts) */
  fontFaces: string;
  /** Generated CSS type scale variables */
  typeScale: string;
}

// ----- Page Metadata -----

export interface PageMeta {
  route: string;
  title: string;
  description: string | null;
  publishedAt: string | null;
  builtAt: string;
  /** Open Graph image URL */
  ogImage?: string;
  /** Canonical URL */
  canonical?: string;
}

// ----- Image Utilities -----

export interface ImageOptions {
  width?: number;
  height?: number;
  /** Default: true for all non-hero images */
  lazy?: boolean;
  /** srcset sizes attribute */
  sizes?: string;
  /** Alt text */
  alt?: string;
  /** Image format hint */
  format?: 'webp' | 'avif' | 'jpg' | 'png';
}

// ----- Section System -----

export interface SectionContext {
  /** Resolved data from CmsViewSlot.dataSource */
  data: unknown;
  /** Static props from CmsViewSlot.props */
  props: Record<string, unknown>;
  /** Resolved theme with CSS custom properties */
  theme: ResolvedTheme;
  /** Slot name from CmsViewSlot.slotName */
  slotName: string;
  /** Asset URL resolver — storage-agnostic */
  resolveAsset: (assetId: string, options?: ImageOptions) => string;
}

/** A section renderer is a pure function: context → HTML string */
export type SectionRenderer = (ctx: SectionContext) => string;

export type SectionCategory =
  | 'hero'
  | 'content'
  | 'social-proof'
  | 'conversion'
  | 'navigation'
  | 'layout'
  | 'visual';

export interface SectionMeta {
  /** Unique section ID, stored in CmsViewSlot.component */
  id: string;
  /** Human-readable name */
  name: string;
  /** Short description */
  description: string;
  /** Section category for gallery grouping */
  category: SectionCategory;
  /** Expected data source type */
  expectedDataSource: 'static' | 'artifact' | 'artifact_list' | 'schema_type' | 'none';
  /** Required props (keys that must be present in slot.props or slot.data) */
  requiredProps: string[];
  /** Optional props */
  optionalProps: string[];
  /**
   * Which section transitions (the moves a section makes while a visitor
   * scrolls, see section-transitions/words.ts) this section may take. Left
   * out means `all`. `calm` is for a section people press things in, such as
   * questions and answers: it only ever gets the plain moves. `none` is for
   * the top bar and the bottom bar.
   */
  transitions?: SectionTransitionSupport;
}

/** A registered section: renderer + metadata + CSS */
export interface SectionRegistration {
  meta: SectionMeta;
  render: SectionRenderer;
  css: string;
}

// ----- Template System -----

export interface SectionSlotDefault {
  /** Maps to CmsViewSlot.slotName */
  slotName: string;
  /** Maps to CmsViewSlot.component — the section renderer ID */
  component: string;
  /** Expected data source type for this slot */
  expectedDataSource: 'static' | 'artifact' | 'artifact_list' | 'schema_type' | 'none';
  /** Is this section required for the template to render? */
  required: boolean;
}

// 'article' added 2026-07-13: spoke-article.ts declared it from day one —
// the union predated the preset and was the package's only TemplateCategory
// tsc error, hollowing out the compiler-enforcement contract below.
//
// TEMPLATE_CATEGORIES is the single source of truth (Rule 6) — TemplateCategory
// is derived from it, and any Zod schema validating a category (e.g. the
// custom-templates capture route, Task #149) must build its enum from this
// same array rather than hand-duplicating the literal list, so the two can
// never silently drift apart.
export const TEMPLATE_CATEGORIES = ['landing', 'blog', 'docs', 'product', 'corporate', 'article'] as const;
export type TemplateCategory = typeof TEMPLATE_CATEGORIES[number];

export interface TemplateGalleryMeta {
  /** Inline SVG wireframe thumbnail (~2KB) */
  thumbnailSvg: string;
  /** Short marketing tagline */
  tagline: string;
  /** Search/filter tags */
  tags: string[];
  /** Sections included in default layout */
  includedSections: string[];
  /** Suggested color schemes */
  suggestedColorSchemes: Array<{
    name: string;
    colors: Pick<ThemeColors, 'primary' | 'secondary' | 'accent'>;
  }>;
}

export interface TemplateDefinition {
  /** Unique ID stored in CmsView.template field */
  id: string;
  /** Human-readable name */
  name: string;
  /** Short description */
  description: string;
  /** Template category */
  category: TemplateCategory;
  /**
   * Collection this template ships in (matches CmsTemplateCollection.slug).
   * REQUIRED, doubly enforced: the compiler rejects a definition without it
   * and registerTemplate() throws on an empty string — the templates API
   * exposes it per template, and Phase 6's gallery groups by it.
   */
  collection: string;
  /** Ordered default sections — the layout recipe */
  defaultSections: SectionSlotDefault[];
  /** Default theme configuration */
  defaultTheme: ThemeConfig;
  /** Gallery metadata for template picker UI */
  gallery: TemplateGalleryMeta;
  /** HTML document wrapper: produces full <html> document */
  documentWrapper: (content: string, theme: ResolvedTheme, meta: PageMeta) => string;
  /**
   * How sections of this template's pages hand over while scrolling, for
   * every section that has no pick of its own. Wins over the theme's default.
   * Left out, nothing moves unless a section has a pick. An unknown word is
   * refused with CMS_352.
   */
  sectionTransitions?: SectionTransitionDefaults;
}

// ----- Render Output -----

export interface RenderedPage {
  /** Complete HTML document */
  html: string;
  /** The route this page was rendered for */
  route: string;
  /** Critical CSS size in bytes */
  criticalCssBytes: number;
  /** Total CSS size in bytes */
  totalCssBytes: number;
  /** Number of sections rendered */
  sectionCount: number;
  /** ISO timestamp */
  renderedAt: string;
  /**
   * True when pageData.template was not registered and the page rendered
   * through the default template instead. Surfaced by the preview route as
   * the X-CMS-Template-Fallback response header; Phase 2's public-surface
   * gate consumes it next.
   */
  usedFallbackTemplate: boolean;
}

export interface RenderPageOptions {
  /** Brand guide visual for theme resolution layer 2 */
  brandVisual?: {
    primaryColor?: string;
    secondaryColors?: string[];
    typography?: string;
  };
  /** Asset URL resolver (injected by consuming app) */
  resolveAsset?: (assetId: string, options?: ImageOptions) => string;
  /** Canonical URL base, e.g. "https://example.com" */
  baseUrl?: string;
  /**
   * Task #155 (Batch 12 — Visual Live-Edit Page Editor). When true: each
   * slot with a real `PageSlot.id` (every real CmsViewSlot — global
   * nav/footer sections have none and get no wrapper at all) is wrapped in
   * `<div data-cms-slot data-cms-component data-cms-slot-name>`, and the
   * edit-overlay kit (hover controls + postMessage wiring, see
   * `../editor/overlay-kit.ts`) is injected before `</body>`. Default false
   * so the real, cached, anonymous-facing public render is byte-identical
   * to before this option existed — this must never be the default for a
   * page a real visitor could ever receive.
   */
  editMode?: boolean;
  /**
   * For a host whose Content-Security-Policy allows inline scripts by nonce:
   * the nonce to put on the section-transitions script (the only script the
   * renderer itself adds to a visitor's page, and only when a section has a
   * transition). Anything that is not a plain nonce is left out.
   */
  scriptNonce?: string;
}
