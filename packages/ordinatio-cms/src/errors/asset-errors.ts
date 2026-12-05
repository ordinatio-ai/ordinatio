// ===========================================
// CMS ASSET ERRORS (CMS_160-CMS_163)
// ===========================================
// Error codes for the asset mutation helpers
// (src/assets/asset-mutations.ts). Added with
// Task #19's org-scoping so the new not-found
// path carries a ref like every other helper
// (Rule 8) instead of a bare Error.
// Merged into CMS_ERRORS by ../errors.ts.
// ===========================================

import type { CmsErrorDef } from './types';

export const ASSET_ERRORS: Record<string, CmsErrorDef> = {
  CMS_160: {
    code: 'CMS_160',
    file: 'assets/asset-mutations.ts',
    function: 'updateAssetMetadata',
    severity: 'medium',
    recoverable: true,
    description: 'Asset not found under the caller organization.',
    diagnosis: [
      { step: 'Check the asset id', check: 'CmsAsset with that id must exist AND carry the caller organizationId — a cross-org id correctly reads as not-found here' },
    ],
  },
  CMS_161: {
    code: 'CMS_161',
    file: 'assets/asset-mutations.ts',
    function: 'createAsset',
    severity: 'high',
    recoverable: true,
    description: 'Failed to register asset.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure' },
      { step: 'Check schema', check: 'Ensure CmsAsset table exists' },
    ],
  },
  CMS_162: {
    code: 'CMS_162',
    file: 'assets/asset-mutations.ts',
    function: 'updateAssetMetadata',
    severity: 'medium',
    recoverable: true,
    description: 'Failed to update asset metadata.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure (a missing asset is CMS_160, not this)' },
    ],
  },
  CMS_163: {
    code: 'CMS_163',
    file: 'assets/asset-mutations.ts',
    function: 'deleteAsset',
    severity: 'medium',
    recoverable: true,
    description: 'Failed to delete asset.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure' },
    ],
  },
};
