// ===========================================
// CMS TEMPLATES — RICH TEXT SANITIZATION TESTS
// ===========================================
// Direct, mutation-verifiable coverage of sanitizeRichText — the actual
// security boundary for FaqEntry.answer (and any other section field that
// treats its `answer`/similar prop as trusted HTML). See this file's own
// header for the two independent write paths that converge here.
// ===========================================

import { describe, it, expect } from 'vitest';
import { sanitizeRichText } from './sanitize-rich-text';

describe('sanitizeRichText', () => {
  it('returns empty string for empty/falsy input', () => {
    expect(sanitizeRichText('')).toBe('');
  });

  it('strips <script> tags entirely', () => {
    expect(sanitizeRichText('<script>alert(1)</script>Real text')).toBe('Real text');
  });

  it('strips inline event handlers', () => {
    const result = sanitizeRichText('<p onclick="alert(1)">Click me</p>');
    expect(result).not.toContain('onclick');
    expect(result).toContain('Click me');
  });

  it('preserves an allowlisted link and adds target/rel (matches apps/web sanitizeHtml\'s own transform)', () => {
    const result = sanitizeRichText('<a href="https://example.com">a link</a>');
    expect(result).toBe('<a href="https://example.com" target="_blank" rel="noopener noreferrer">a link</a>');
  });

  it('preserves an allowlisted image with its safe attributes', () => {
    const result = sanitizeRichText('<img src="https://example.com/x.jpg" alt="A chair" width="200">');
    expect(result).toContain('src="https://example.com/x.jpg"');
    expect(result).toContain('alt="A chair"');
    expect(result).toContain('width="200"');
  });

  it('strips a javascript: URI from a link href', () => {
    const result = sanitizeRichText('<a href="javascript:alert(1)">click</a>');
    expect(result).not.toContain('javascript:');
  });

  it('strips a javascript: URI from an image src', () => {
    const result = sanitizeRichText('<img src="javascript:alert(1)">');
    expect(result).not.toContain('javascript:');
  });

  it('strips a data: URI from an image src (no embedded-image bypass of the URL-only image model)', () => {
    const result = sanitizeRichText('<img src="data:image/png;base64,AAAA">');
    expect(result).not.toContain('data:');
  });

  it('drops a tag outside the allowlist (e.g. iframe) while keeping its safe text content', () => {
    const result = sanitizeRichText('<iframe src="https://evil.example"></iframe>Real text');
    expect(result).not.toContain('<iframe');
    expect(result).toContain('Real text');
  });

  it('preserves basic formatting tags (bold, italic, lists)', () => {
    const result = sanitizeRichText('<p><b>Bold</b> and <i>italic</i></p><ul><li>One</li></ul>');
    expect(result).toBe('<p><b>Bold</b> and <i>italic</i></p><ul><li>One</li></ul>');
  });

  it('passes plain text through byte-identical when it has no markup', () => {
    const plain = 'Yes, we offer alterations for any chair purchased through us.';
    expect(sanitizeRichText(plain)).toBe(plain);
  });
});
