// ===========================================
// CMS SSG BUILDER ERRORS (CMS_238-CMS_239)
// ===========================================
// Errors thrown by the static-site-generation
// layer (src/ssg). Merged into CMS_ERRORS by
// ../errors.ts.
// ===========================================

import type { CmsErrorDef } from './types';

export const SSG_ERRORS: Record<string, CmsErrorDef> = {
  CMS_238: {
    code: 'CMS_238',
    file: 'src/ssg/global-sections.ts',
    function: 'fetchGlobalSections',
    // 'high' (canonical 'error'): this throw fails the entire page render —
    // classifying it below CMS_100's single-row create failure ('high')
    // would suppress user notification for the bigger failure.
    severity: 'high',
    recoverable: true,
    description:
      'CmsGlobalSection query failed — the delegate exists but findMany threw. A page must never silently render without its sitewide navigation/footer.',
    diagnosis: [
      { step: 'Read the underlying Prisma error', check: 'context.error — connection refused / relation does not exist / permission denied' },
      { step: 'Verify the table exists in the target DB', check: 'SELECT 1 FROM "CmsGlobalSection" LIMIT 1 — absent means the client was generated ahead of the migration (cms Task #2, debt CMS-1)' },
      { step: 'Verify the org scope input', check: "context.organizationId — must equal the org scope the page's views were loaded under; '' is legacy/pre-tenant only, never 'the main site'" },
      { step: 'If client and DB disagree, resync them', check: 'pnpm db:push / prisma migrate status — client-vs-DB drift is the known CMS-1 failure mode' },
    ],
  },
  CMS_239: {
    code: 'CMS_239',
    file: 'src/ssg/builder.ts',
    function: 'buildPageData / buildSiteIndex',
    severity: 'high',
    recoverable: true,
    description: 'SSG build query failed.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure (a global-section failure is CMS_238, not this)' },
      { step: 'Check which entry point failed', check: 'context.route (buildPageData) vs its absence (buildSiteIndex)' },
    ],
  },
};
