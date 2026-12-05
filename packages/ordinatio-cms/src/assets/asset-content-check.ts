// What an upload's bytes must look like for the type it claims. The type a
// browser reports is only what the uploader said, so it is checked against
// the file itself before the file is stored.

const ascii = (bytes: Uint8Array, from: number, text: string): boolean =>
  [...text].every((character, index) => bytes[from + index] === character.charCodeAt(0));

// An SVG is a document that can run script. Rather than try to strip it, a
// file with anything that can run or load code is refused outright.
const ACTIVE_TAG = /<(?:[^\s<>/:=]+:)?(?:script|foreignObject|iframe|embed|object|audio|video)\b|<!ENTITY|<!DOCTYPE[^>]*\[|<\?xml-stylesheet|@import/i;
const ACTIVE_VALUE = /\son[a-z]+\s*=|javascript:|vbscript:|data:/i;

// XML decodes character references before a browser reads the value, so the
// check reads what the browser will read.
function decodeReferences(text: string): string {
  const named: Record<string, string> = { colon: ':', tab: '\t', newline: '\n', lpar: '(', rpar: ')', quot: '"', apos: "'", amp: '&', lt: '<', gt: '>' };
  const code = (n: number): string => (Number.isFinite(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '');
  return text
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => code(parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_m, dec: string) => code(parseInt(dec, 10)))
    .replace(/&([a-z]+);/gi, (m, name: string) => named[name.toLowerCase()] ?? m);
}

/** Whether SVG markup contains anything that can run or load code, read the way a browser reads it. */
export function svgHasActiveContent(text: string): boolean {
  const decoded = decodeReferences(text);
  // Whitespace and control characters inside a scheme are ignored by browsers.
  const squeezed = decoded.replace(/[\u0000- \u007f-\u009f]/g, '');
  return ACTIVE_TAG.test(decoded) || ACTIVE_VALUE.test(decoded) || ACTIVE_VALUE.test(squeezed) || ACTIVE_TAG.test(squeezed);
}

/** The reason a file cannot be what it claims to be, or null when it can. */
export function contentProblem(type: string, head: Uint8Array, wholeText?: () => Promise<string>): string | Promise<string | null> | null {
  switch (type) {
    case 'image/png':
      return head[0] === 0x89 && ascii(head, 1, 'PNG') ? null : 'The file is not a PNG image';
    case 'image/jpeg':
      return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff ? null : 'The file is not a JPEG image';
    case 'image/gif':
      return ascii(head, 0, 'GIF87a') || ascii(head, 0, 'GIF89a') ? null : 'The file is not a GIF image';
    case 'image/webp':
      return ascii(head, 0, 'RIFF') && ascii(head, 8, 'WEBP') ? null : 'The file is not a WebP image';
    case 'video/mp4':
    case 'video/quicktime':
      return ascii(head, 4, 'ftyp') || ascii(head, 4, 'moov') || ascii(head, 4, 'mdat') || ascii(head, 4, 'wide') ? null : 'The file is not a video of the type it claims';
    case 'video/webm':
      return head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3 ? null : 'The file is not a WebM video';
    case 'image/svg+xml':
      return (async () => {
        const text = (await wholeText!()).replace(/^﻿/, '');
        if (!/^\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE\s+svg[^>[]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(text)) return 'The file is not an SVG image';
        return svgHasActiveContent(text) ? 'The SVG contains script or other active content' : null;
      })();
    default:
      return 'The file type is not accepted';
  }
}
