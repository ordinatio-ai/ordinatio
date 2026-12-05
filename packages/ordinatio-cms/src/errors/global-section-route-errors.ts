// Errors for the sections every page of a site shares (navigation, footer).
// They have codes of their own so a report can be told apart from a
// failure on an ordinary page.
//
// no-test-ok — data only; errors.test.ts asserts the entries.

import type { CmsErrorDef } from './types';

export const GLOBAL_SECTION_ROUTE_ERRORS: Record<string, CmsErrorDef> = {
  CMS_GLOBAL_SECTION_INVALID_KEY: {
    code: 'CMS_GLOBAL_SECTION_INVALID_KEY',
    file: 'packages/ordinatio-cms/src/api/global-sections.ts',
    function: 'getGlobalSection / updateGlobalSection',
    severity: 'low',
    recoverable: true,
    description: 'The [key] URL segment is not one of GLOBAL_SECTION_KEYS (navigation, footer) (400) — these are the only two sitewide section keys the render engine (mergeGlobalSections) ever recognizes; any other key can never be satisfied by this route\'s own write.',
    diagnosis: [
      { step: 'User-facing — only "navigation" or "footer" are valid', check: 'GLOBAL_SECTION_KEYS, exported from @ordinatio/cms' },
    ],
  },
  CMS_GLOBAL_SECTION_NOT_FOUND: {
    code: 'CMS_GLOBAL_SECTION_NOT_FOUND',
    file: 'packages/ordinatio-cms/src/api/global-sections.ts',
    function: 'getGlobalSection',
    severity: 'low',
    recoverable: true,
    description: 'No CmsGlobalSection row exists for this key and organization yet (404) — this org has not migrated this section to sitewide (or it genuinely has none); PATCH upserts, so this is never a blocker for creating one.',
    diagnosis: [
      { step: 'Not a fault', check: 'a normal 404 — PATCH the same [key] to create it' },
    ],
  },
  CMS_GLOBAL_SECTION_UPDATE: {
    code: 'CMS_GLOBAL_SECTION_UPDATE',
    file: 'packages/ordinatio-cms/src/api/global-sections.ts',
    function: 'getGlobalSection / updateGlobalSection',
    severity: 'medium',
    recoverable: true,
    description: 'Reading or saving a sitewide section failed for a reason other than validation (500). Also raised when the section was saved but the host could not refresh the public site afterwards.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — storage error code, connection failure, an unreadable request body, or the host\'s own refresh error' },
      { step: 'Was the section saved?', check: 'if the error came from the host\'s refresh, the row holds the new content and only the public site is behind' },
    ],
  },
};
