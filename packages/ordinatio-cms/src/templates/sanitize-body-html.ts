// Cleans the HTML of page bodies, article bodies and feed items before it is
// written, unescaped, into a page or a feed. It is wider than the rich-text
// cleaner used for FAQ answers because bodies carry headings, quotes, tables
// and figures, and narrower than anything that can run code: no script,
// styles, event handlers, forms, frames or non-web link schemes.

import sanitize from 'sanitize-html';

const BODY_CONFIG: sanitize.IOptions = {
  allowedTags: [
    'p', 'br', 'hr', 'b', 'i', 'u', 's', 'strong', 'em', 'small', 'mark', 'sub', 'sup', 'code', 'pre', 'span', 'div',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'cite', 'q', 'abbr',
    'ul', 'ol', 'li', 'dl', 'dt', 'dd',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
    'figure', 'figcaption', 'a', 'img', 'iframe',
  ],
  allowedAttributes: {
    '*': ['class', 'id', 'title', 'lang', 'dir'],
    a: ['href', 'target', 'rel', 'class', 'id', 'title'],
    img: ['src', 'alt', 'width', 'height', 'loading', 'class', 'id', 'title'],
    iframe: ['src', 'title', 'loading', 'allowfullscreen', 'sandbox', 'width', 'height', 'class'],
    td: ['colspan', 'rowspan', 'class'],
    th: ['colspan', 'rowspan', 'scope', 'class'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel', 'sms'],
  allowProtocolRelative: true,
  // The publisher's video block is the only frame a body may hold: a YouTube
  // embed. A frame from any other host is removed.
  allowedIframeHostnames: ['www.youtube.com', 'www.youtube-nocookie.com'],
  // A frame whose host was refused has lost its address and is removed whole.
  exclusiveFilter: frame => frame.tag === 'iframe' && !frame.attribs.src,
  transformTags: {
    // The frame's sandbox is fixed here, not taken from the author.
    iframe: (tagName, attribs) => ({ tagName, attribs: { ...attribs, sandbox: 'allow-scripts allow-same-origin allow-presentation' } }),
    a: (tagName, attribs) => (attribs.target === '_blank' ? { tagName, attribs: { ...attribs, rel: 'noopener noreferrer' } } : { tagName, attribs }),
  },
};

/** The HTML with anything that can run code or load a frame removed; markup that was already safe is kept. */
export function sanitizeBodyHtml(html: string): string {
  if (!html) return '';
  // sanitize-html writes void elements as `<br />`; authors write `<br>`, so
  // the original form is restored and a page's bytes stay as they were.
  return sanitize(html, BODY_CONFIG).replace(/<(br|hr|img)((?:\s[^<>]*?)?) \/>/g, '<$1$2>');
}

const SVG_CONFIG: sanitize.IOptions = {
  allowedTags: ['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'title', 'desc'],
  allowedAttributes: {
    '*': [
      'xmlns', 'viewBox', 'width', 'height', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-opacity',
      'fill-opacity', 'fill-rule', 'clip-rule', 'opacity', 'd', 'points', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'offset',
      'stop-color', 'stop-opacity', 'transform', 'gradientUnits', 'gradientTransform', 'preserveAspectRatio', 'aria-hidden', 'class', 'id', 'clip-path', 'mask',
    ],
  },
  // SVG tag and attribute names are case sensitive (viewBox, linearGradient).
  parser: { lowerCaseTags: false, lowerCaseAttributeNames: false },
};

/** Inline SVG markup reduced to drawing elements and presentation attributes: no script, links, styles or event handlers. */
export function sanitizeInlineSvg(svg: string): string {
  return sanitize(svg, SVG_CONFIG);
}
