// ===========================================
// BLOB STORAGE HELPERS — shared by the upload route and the migration script
// ===========================================
// Two small, pure functions used identically by
// apps/web/src/app/api/cms/assets/route.ts (live uploads) and
// packages/database/scripts/migrate-cms-assets-to-blob.ts (one-time
// migration) — extracted here so the two call sites cannot silently drift
// (CLAUDE.md: "duplicated logic — extract to a shared function").
//
// No @vercel/blob dependency here — these are pure string/buffer transforms,
// not Blob API calls. Storage-agnostic in the same spirit as blob-url-map.ts.
// ===========================================
// DEPENDS ON: nothing
// USED BY: apps/web/src/app/api/cms/assets/route.ts,
//   packages/database/scripts/migrate-cms-assets-to-blob.ts
// ===========================================

/**
 * Strips path separators, parent-directory segments, and control
 * characters from a user-supplied filename before it's interpolated into a
 * Blob storage pathname. A filename containing "/", "..", or control
 * characters must never let an uploader influence the storage key's
 * directory structure (the org-id + UUID prefix is the only thing that
 * should determine where an object lands).
 */
export function sanitizeBlobFilename(filename: string): string {
  return filename
    .replace(/[/\\]/g, '_')
    .replace(/\.\./g, '_')
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x1f\x7f]/g, '')
    .trim() || 'file';
}

/**
 * Decodes a `data:<mime>;base64,<bytes>` URL into its mime type and raw
 * bytes. Returns null for anything that doesn't match the shape (a
 * malformed or already-migrated storageUrl) — never throws.
 */
export function decodeDataUrl(dataUrl: string): { mimeType: string; buffer: Buffer } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  const [, mimeType, base64] = match;
  return { mimeType, buffer: Buffer.from(base64, 'base64') };
}
