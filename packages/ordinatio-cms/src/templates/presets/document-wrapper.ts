// ===========================================
// CMS TEMPLATES — SHARED DOCUMENT WRAPPER
// ===========================================
// Produces the full HTML document shell used
// by all template presets. Includes <head> with
// meta tags, critical CSS placeholder, and
// semantic <body> structure.
// ===========================================

import type { ResolvedTheme, PageMeta } from '../types';
import { escapeHtml, safeHref } from '../image-utils';

/**
 * Standard HTML document wrapper shared by all presets.
 * The <!--CRITICAL_CSS--> placeholder is replaced by the renderer
 * with the inlined critical CSS <style> tag.
 */
export function standardDocumentWrapper(
  content: string,
  theme: ResolvedTheme,
  meta: PageMeta,
): string {
  const title = escapeHtml(meta.title);
  const description = meta.description ? escapeHtml(meta.description) : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  ${description ? `<meta name="description" content="${description}" />` : ''}
  ${meta.canonical ? `<link rel="canonical" href="${escapeHtml(safeHref(meta.canonical))}" />` : ''}
  <meta property="og:title" content="${title}" />
  ${description ? `<meta property="og:description" content="${description}" />` : ''}
  ${meta.ogImage ? `<meta property="og:image" content="${escapeHtml(meta.ogImage)}" />` : ''}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="generator" content="Ordinatio CMS" />
  <!--CRITICAL_CSS-->
</head>
<body>
${content}
</body>
</html>`;
}
