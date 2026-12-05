// ===========================================
// CMS DEPENDENCY ERRORS (CMS_170)
// ===========================================
// Errors thrown by the dependency tracker's
// mutation layer (src/dependencies). Merged into
// CMS_ERRORS by ../errors.ts.
// ===========================================

import type { CmsErrorDef } from './types';

export const DEPENDENCY_ERRORS: Record<string, CmsErrorDef> = {
  CMS_170: {
    code: 'CMS_170',
    file: 'src/dependencies/dependency-mutations.ts',
    function: 'refreshDependencies',
    severity: 'medium',
    recoverable: true,
    description: 'Dependency refresh failed — the transactional read/delete/create flow rolled back; the dependency graph is unchanged.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure; context.refCount is how many references the scanner found' },
      { step: 'Safe to retry', check: 'the whole refresh is one transaction — a failure leaves no partial state, so re-running the save re-derives the graph' },
    ],
  },
};
