// ===========================================
// CMS PAGE TEMPLATE ERRORS (CMS_240-CMS_245)
// ===========================================
// Every code the page-template routes return
// (apps/web api/cms/page-templates + [id]) —
// all emitted via cmsError(), so each response
// carries a timestamped ref whose diagnosis
// resolves from this registry (Rule 8; before
// 2026-07-13 these codes were unregistered and
// resolved through the unknown-code fallback).
// Merged into CMS_ERRORS by ../errors.ts.
// ===========================================

import type { CmsErrorDef } from './types';

export const PAGE_TEMPLATE_ERRORS: Record<string, CmsErrorDef> = {
  CMS_240: {
    code: 'CMS_240',
    file: 'apps/web/src/app/api/cms/page-templates/route.ts',
    function: 'POST',
    severity: 'low',
    recoverable: true,
    description: 'Save-as-template failed: the source view was not found under the caller organization (404).',
    diagnosis: [
      { step: 'Check the viewId', check: 'CmsView with that id must exist AND carry the caller organizationId — a cross-org id correctly 404s here' },
    ],
  },
  CMS_241: {
    code: 'CMS_241',
    file: 'apps/web/src/app/api/cms/page-templates/route.ts',
    function: 'POST',
    severity: 'low',
    recoverable: true,
    description: 'Save-as-template rejected: the source view has zero slots — an empty template would be useless (400).',
    diagnosis: [
      { step: 'User-facing — add sections to the page before saving it as a template', check: 'n/a, not a system fault' },
    ],
  },
  CMS_242: {
    code: 'CMS_242',
    file: 'apps/web/src/app/api/cms/page-templates/[id]/route.ts',
    function: 'DELETE',
    severity: 'low',
    recoverable: true,
    description: 'Template delete failed: no template with that id under the caller organization (404).',
    diagnosis: [
      { step: 'Check the template id', check: 'CmsPageTemplate with that id must exist AND carry the caller organizationId — a cross-org id correctly 404s here' },
    ],
  },
  CMS_243: {
    code: 'CMS_243',
    file: 'apps/web/src/app/api/cms/page-templates/[id]/route.ts',
    function: 'DELETE',
    severity: 'medium',
    recoverable: true,
    description: 'Page template delete failed for a reason other than not-found (not-found is CMS_242).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code, connection failure' },
      { step: 'Verify the table exists', check: 'SELECT 1 FROM "CmsPageTemplate" LIMIT 1 — the model ships with the cms Task #2 migration (scripts/migrate-cms-schema-bundle.ts)' },
    ],
  },
  CMS_244: {
    code: 'CMS_244',
    file: 'apps/web/src/app/api/cms/page-templates/route.ts',
    function: 'GET / POST',
    severity: 'medium',
    recoverable: true,
    description: 'Page template list/save failed for a reason other than a name conflict (name conflicts are CMS_245; delete failures are CMS_243).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code, connection failure, or serialization issue' },
      { step: 'Verify the table exists', check: 'SELECT 1 FROM "CmsPageTemplate" LIMIT 1 — the model ships with the cms Task #2 migration (scripts/migrate-cms-schema-bundle.ts)' },
      { step: 'Which verb failed?', check: 'the log line names the route: "Failed to list/save page template(s)"' },
    ],
  },
  CMS_245: {
    code: 'CMS_245',
    file: 'apps/web/src/app/api/cms/page-templates/route.ts',
    function: 'POST',
    severity: 'low',
    recoverable: true,
    description: 'A page template with this name already exists for this organization (unique constraint) — surfaced as a 409, never a generic 500.',
    diagnosis: [
      { step: 'Check unique constraint', check: '@@unique([name, organizationId]) on CmsPageTemplate — P2002' },
      { step: 'User-facing — ask them to pick a different template name', check: 'n/a, not a system fault' },
    ],
  },
};
