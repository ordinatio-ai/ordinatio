// ===========================================
// sanitizeBlobFilename + decodeDataUrl — TESTS
// ===========================================
// Every test names the specific wrong implementation it catches (Rule 18).
// ===========================================

import { describe, it, expect } from 'vitest';
import { sanitizeBlobFilename, decodeDataUrl } from './blob-storage-helpers';

describe('sanitizeBlobFilename', () => {
  it('passes a normal filename through unchanged', () => {
    expect(sanitizeBlobFilename('photo.png')).toBe('photo.png');
  });

  it('strips forward slashes — an uploader must never redirect the storage path via a filename like "../../secrets"', () => {
    expect(sanitizeBlobFilename('a/b/c.png')).toBe('a_b_c.png');
  });

  it('strips backslashes', () => {
    expect(sanitizeBlobFilename('a\\b\\c.png')).toBe('a_b_c.png');
  });

  it('strips ".." parent-directory segments', () => {
    expect(sanitizeBlobFilename('../../etc/passwd')).not.toContain('..');
  });

  it('strips control characters (e.g. a null byte)', () => {
    expect(sanitizeBlobFilename('evil\x00.png')).toBe('evil.png');
  });

  it('falls back to "file" for an empty or whitespace-only result', () => {
    expect(sanitizeBlobFilename('   ')).toBe('file');
    expect(sanitizeBlobFilename('')).toBe('file');
  });

  it('a lone separator becomes an underscore, not empty — "/" is replaced, not stripped to nothing', () => {
    expect(sanitizeBlobFilename('/')).toBe('_');
  });
});

describe('decodeDataUrl', () => {
  it('decodes a well-formed data: URL into mimeType + buffer', () => {
    const dataUrl = `data:image/png;base64,${Buffer.from('hello').toString('base64')}`;
    const result = decodeDataUrl(dataUrl);
    expect(result?.mimeType).toBe('image/png');
    expect(result?.buffer.toString()).toBe('hello');
  });

  it('returns null for a malformed data: URL — never throws', () => {
    expect(decodeDataUrl('data:not-valid')).toBeNull();
    expect(decodeDataUrl('https://example.com/not-a-data-url.png')).toBeNull();
    expect(decodeDataUrl('')).toBeNull();
  });
});
