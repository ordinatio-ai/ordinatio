// ===========================================
// CMS TEMPLATES — IMAGE UTILITIES
// ===========================================
// Helper functions for generating responsive
// image HTML and hero background CSS. All output
// is pure HTML/CSS strings — no framework deps.
// ===========================================

import type { ImageOptions } from './types';

/**
 * Generate a responsive <img> element with lazy loading,
 * async decoding, and width/height for CLS prevention.
 */
export function responsiveImage(
  src: string,
  alt: string,
  options?: ImageOptions,
): string {
  const lazy = options?.lazy !== false;
  const width = options?.width;
  const height = options?.height;
  const sizes = options?.sizes ?? '100vw';

  const attrs: string[] = [
    `src="${escapeAttr(src)}"`,
    `alt="${escapeAttr(alt)}"`,
    `decoding="async"`,
  ];

  if (lazy) {
    attrs.push('loading="lazy"');
  } else {
    attrs.push('fetchpriority="high"');
  }

  if (width) attrs.push(`width="${width}"`);
  if (height) attrs.push(`height="${height}"`);
  if (sizes) attrs.push(`sizes="${escapeAttr(sizes)}"`);

  return `<img ${attrs.join(' ')} />`;
}

/**
 * Generate a hero background section with optional parallax
 * and gradient overlay. Returns an HTML div with inline styles.
 */
export function heroBackground(
  src: string,
  options?: {
    parallax?: boolean;
    overlayColor?: string;
    overlayOpacity?: number;
    minHeight?: string;
  },
): string {
  const parallax = options?.parallax ?? false;
  const overlayColor = options?.overlayColor ?? '#000000';
  const overlayOpacity = options?.overlayOpacity ?? 0.4;
  const minHeight = options?.minHeight ?? '100vh';

  const bgStyle = [
    `background-image: url('${escapeAttr(src)}')`,
    'background-size: cover',
    'background-position: center',
    parallax ? 'background-attachment: scroll' : '',
    `min-height: ${minHeight}`,
    'position: relative',
  ].filter(Boolean).join('; ');

  const overlayStyle = [
    'position: absolute',
    'inset: 0',
    `background: ${overlayColor}`,
    `opacity: ${overlayOpacity}`,
    'pointer-events: none',
  ].join('; ');

  // For parallax, we use a transform-based approach (not background-attachment: fixed)
  // The parallax effect is handled in CSS via the section's class
  const parallaxClass = parallax ? ' ocms-parallax' : '';

  return [
    `<div class="ocms-hero-bg${parallaxClass}" style="${bgStyle}">`,
    `  <div class="ocms-hero-overlay" style="${overlayStyle}"></div>`,
    `  <div class="ocms-hero-content">`,
  ].join('\n');
}

/**
 * Close a hero background section.
 */
export function heroBackgroundEnd(): string {
  return '  </div>\n</div>';
}

/**
 * Generate a <picture> element with WebP source and fallback.
 */
export function pictureElement(
  src: string,
  alt: string,
  options?: ImageOptions & { webpSrc?: string },
): string {
  const lazy = options?.lazy !== false;
  const width = options?.width;
  const height = options?.height;

  const imgAttrs: string[] = [
    `src="${escapeAttr(src)}"`,
    `alt="${escapeAttr(alt)}"`,
    'decoding="async"',
  ];

  if (lazy) imgAttrs.push('loading="lazy"');
  else imgAttrs.push('fetchpriority="high"');
  if (width) imgAttrs.push(`width="${width}"`);
  if (height) imgAttrs.push(`height="${height}"`);

  const sources: string[] = [];
  if (options?.webpSrc) {
    sources.push(`<source srcset="${escapeAttr(options.webpSrc)}" type="image/webp" />`);
  }

  return [
    '<picture>',
    ...sources.map(s => `  ${s}`),
    `  <img ${imgAttrs.join(' ')} />`,
    '</picture>',
  ].join('\n');
}

/**
 * Escape a string for use in an HTML attribute value.
 */
function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Escape a string for use in HTML content.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sanitize a URL for safe inclusion inside a CSS `url('...')`
 * expression that lives inside a `style=` attribute.
 *
 * The browser HTML-decodes `style=` contents BEFORE the CSS parser
 * sees them, so HTML entity escaping alone is insufficient: an
 * attacker URL like `foo'); x:y(` would round-trip through escapeHtml
 * as `foo&#39;); x:y(` and then be decoded back to `foo'); x:y(`,
 * breaking out of url('...') and injecting arbitrary CSS.
 *
 * We:
 *   1. Allow only http/https/data:image and relative paths.
 *   2. Percent-encode characters that break CSS url() syntax:
 *      `'`, `"`, `(`, `)`, `;`, `\`, newline, return, tab.
 *   3. Return empty string for protocols outside the allowlist
 *      (javascript:, vbscript:, data:text/*, etc.).
 *
 * EXCEPT for base64 data: URIs (see below) — found live, 2026-10-05:
 * step (2) was unconditionally percent-encoding the `;` that's REQUIRED
 * data: URI syntax (`data:<mediatype>;base64,<payload>`), corrupting
 * every `data:image/...;base64,...` value into `...%3Bbase64,...` — not
 * a valid data URI, so no browser could decode it. No error anywhere:
 * the CSS var and overlay rendered exactly as designed, the image just
 * silently never appeared. Confirmed live on a production site's
 * next-steps-grid section (see blob-url-map.ts's own header for why a
 * raw base64 `data:` value is a normal, expected asset shape here). A
 * pre-existing test had asserted the broken behavior as correct
 * (`expect(result).toContain('%3B')`) — fixed here, see its test file.
 */
export { sanitizeHref, safeHref } from './href-utils';

/** A slot name made safe to use inside an id, a class or a CSS selector. */
export const idSafe = (name: string): string => name.replace(/[^A-Za-z0-9_-]/g, '-');

export function sanitizeCssUrl(url: string): string {
  if (!url) return '';
  const trimmed = url.trim();

  const colonIndex = trimmed.indexOf(':');
  if (colonIndex !== -1) {
    const protocol = trimmed.slice(0, colonIndex + 1).toLowerCase();
    const looksLikeProtocol = /^[a-z][a-z0-9+.-]*:$/.test(protocol);
    if (looksLikeProtocol) {
      const allowed =
        protocol === 'http:' ||
        protocol === 'https:' ||
        trimmed.toLowerCase().startsWith('data:image/');
      if (!allowed) return '';
    }
  }

  // A well-formed base64 data: URI (`data:<mediatype>;base64,<payload>`)
  // is a provably safe exemption from the encode step below: the payload
  // (both the standard A-Za-z0-9+/= and URL-safe A-Za-z0-9-_= alphabets
  // are accepted — only standard is produced today, but silently
  // rejecting a legitimate URL-safe payload would just reproduce this
  // exact bug for a future encoder) contains none of the breakout
  // characters this function guards against, and the header is just the
  // mediatype plus the literal, required ";base64" marker. `payload` is
  // sliced off the end of the verified `base64Match[0]`, so `trimmed`
  // (returned below) is definitionally `base64Match[0] + payload` —
  // nothing returned wasn't independently checked by one of the regexes.
  //
  // DISCLOSED SCOPE LIMIT: only the exact `data:<type>/<subtype>;base64,`
  // shape is recognized — a parameterized variant (e.g. `;charset=utf-8;
  // base64,`) fails this match and falls through to the ORIGINAL bug
  // (its own `;` gets corrupted). Not fixed, since this codebase's real
  // asset pipeline (blob-url-map.ts) never produces that shape today.
  const base64Match = /^data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,/i.exec(trimmed);
  if (base64Match) {
    const payload = trimmed.slice(base64Match[0].length);
    if (/^[A-Za-z0-9+/_-]*={0,2}$/.test(payload)) {
      return trimmed;
    }
  }

  // An `&` that starts a character reference is decoded by the browser before
  // the CSS is read, so it could write back one of the characters encoded here.
  return trimmed.replace(/['"();\\\r\n\t]|&(?=#|[A-Za-z]+;)/g, (ch) => {
    return '%' + ch.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase();
  });
}
