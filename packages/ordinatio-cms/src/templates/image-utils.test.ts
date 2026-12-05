import { describe, it, expect } from 'vitest';
import { sanitizeCssUrl, sanitizeHref } from './image-utils';

describe('sanitizeHref', () => {
  it.each([
    ['https://example.com/a?b=1&c=2', 'https://example.com/a?b=1&c=2'],
    ['http://example.com', 'http://example.com'],
    ['mailto:a@b.co', 'mailto:a@b.co'],
    ['tel:+13135551212', 'tel:+13135551212'],
    ['/custom-orders', '/custom-orders'],
    ['#book', '#book'],
    ['book/max', 'book/max'],
    ['  https://example.com  ', 'https://example.com'],
  ])('keeps %s', (input, expected) => {
    expect(sanitizeHref(input)).toBe(expected);
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' javascript:alert(1)',
    'java\nscript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
  ])('replaces %j with #', (input) => {
    expect(sanitizeHref(input)).toBe('#');
  });

  it('replaces an empty or whitespace-only value with #', () => {
    expect(sanitizeHref('')).toBe('#');
    expect(sanitizeHref('   ')).toBe('#');
  });
});

describe('sanitizeCssUrl and character references', () => {
  it('encodes an ampersand that starts a character reference, so it cannot decode into a quote or bracket', () => {
    const hostile = '/a&#39&#41&#59position:fixed&#59&#40//evil.example/x&#41&apos;&semi;';

    expect(sanitizeCssUrl(hostile)).not.toMatch(/&#|&apos;|&semi;/);
    expect(sanitizeCssUrl(hostile)).toContain('%26#39');
  });

  it('leaves the ampersands of an ordinary query string alone', () => {
    expect(sanitizeCssUrl('https://img.example/p.jpg?w=1920&q=80&fit=crop')).toBe('https://img.example/p.jpg?w=1920&q=80&fit=crop');
  });
});
