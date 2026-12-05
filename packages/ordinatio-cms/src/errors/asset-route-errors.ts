// ===========================================
// CMS ASSET ROUTE ERRORS (CMS_247, CMS_275, CMS_276, CMS_372)
// ===========================================
// Split out of route-errors.ts (Rule 1 — that file crossed 400 lines once
// CMS_275/CMS_276 were registered during Task #67's Vercel Blob migration).
// Every code here is emitted by the api/cms/assets route family
// (assets/route.ts's POST upload, assets/[id]/route.ts's GET serve) — same
// split precedent as view-route-errors.ts (CMS_VIEW_* codes), grouping by
// route family rather than leaving one file to grow unbounded.
// Merged into CMS_ERRORS by ../errors.ts.
// no-test-ok: pure data (a Record<string, CmsErrorDef> literal, no logic)
// — exercised by the shared ../errors.test.ts (Rule 16 key-set + per-field
// assertions), matching every sibling file in this directory.
// ===========================================

import type { CmsErrorDef } from './types';

export const ASSET_ROUTE_ERRORS: Record<string, CmsErrorDef> = {
  CMS_247: {
    code: 'CMS_247',
    file: 'apps/web/src/app/api/cms/assets/[id]/route.ts',
    function: 'GET',
    severity: 'medium',
    recoverable: true,
    description: 'Asset serve failed: malformed stored data URL, or an unexpected error while resolving/decoding the asset (500).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — DB failure vs decode failure; context.assetId names the row' },
      { step: 'Malformed data URL variant', check: 'context.reason === "malformed data URL" → the CmsAsset.storageUrl row does not match data:<mime>;base64,<payload> — inspect/re-upload the asset' },
    ],
  },
  CMS_372: {
    code: 'CMS_372',
    file: 'packages/ordinatio-cms/src/api/assets.ts',
    function: 'listAssets / uploadAsset',
    severity: 'medium',
    recoverable: true,
    description: 'Listing assets, or an upload that failed outside its two named steps, hit an unexpected error (500). Failures storing the file and saving its row have codes of their own (CMS_275, CMS_276).',
    diagnosis: [
      { step: 'Which request failed?', check: 'the log line says "Failed to list assets" or "Failed to upload asset"' },
      { step: 'Read the underlying error', check: 'context.error — storage failure, or a request body that could not be read as a form' },
    ],
  },
  CMS_275: {
    code: 'CMS_275',
    file: 'packages/ordinatio-cms/src/api/assets.ts',
    function: 'uploadAsset',
    severity: 'high',
    recoverable: true,
    description: 'Asset upload to the host\'s file store failed (500) — the store\'s put() threw (network, credentials, or quota fault). The row is never created — a failed upload leaves no orphaned CmsAsset with a broken storageUrl.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — check for a credentials failure, network timeout, or quota/rate-limit response from the host\'s file store' },
      { step: 'Verify store connection', check: 'confirm the host\'s file store is still connected and its credentials are present' },
    ],
  },
  CMS_276: {
    code: 'CMS_276',
    file: 'packages/ordinatio-cms/src/api/assets.ts',
    function: 'uploadAsset',
    severity: 'high',
    recoverable: true,
    description: 'Asset upload succeeded at the host\'s file store (put() returned a real URL) but the subsequent CmsAsset row write failed (500). The handler attempts to delete the orphaned file before returning; context.cleanupFailed indicates whether that cleanup ALSO failed, in which case the file is genuinely leaked and needs manual removal from the store.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — the DB write failure (connection, constraint violation, etc.)' },
      { step: 'Check cleanup status', check: 'context.fileUrl is the orphaned object; context.cleanupFailed === true means delete() also failed and the object needs manual removal from the store' },
    ],
  },
};
