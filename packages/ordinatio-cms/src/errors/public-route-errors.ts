// ===========================================
// CMS PUBLIC ROUTE ERRORS (CMS_274, CMS_277-CMS_278)
// ===========================================
// The api/cms/%5Fpublic/* route family's codes — the anonymous page
// renderer ([[...slug]]/route.ts), sitemap.xml, and the render route's
// slug-validation rejection — live here, split out from the sibling
// ./route-errors.ts once adding CMS_278 (Task #69) pushed that file past
// 400 lines (Rule 1). Same split reason and merge-into-CMS_ERRORS pattern
// as ./asset-route-errors.ts (Task #67) and ./view-route-errors.ts.
// no-test-ok: pure data (an error registry object) — covered by
// ../errors.test.ts's dedicated PUBLIC_ROUTE_ERRORS key-set pin, matching
// the sibling registry files' own (test-file-less) precedent exactly.
// ===========================================

import type { CmsErrorDef } from './types';

export const PUBLIC_ROUTE_ERRORS: Record<string, CmsErrorDef> = {
  CMS_274: {
    code: 'CMS_274',
    file: 'apps/web/src/app/%5Fpublic/[[...slug]]/route.ts',
    function: 'GET',
    severity: 'medium',
    recoverable: true,
    description: 'Public (anonymous) page render failed with an unexpected infra error (500): either resolvePublicCmsContext threw (DB outage during org resolution), buildPageData threw a non-ModuleError infra fault, or renderPage threw a non-diagnostic error. The response body is generic JSON (no template/slot internals, no HTML debug page) — the public site must never echo template names or stack traces to anonymous traffic, unlike the authed preview route.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — check apiLogger output for the real cause (DB outage, malformed view row, renderPage template failure)' },
      { step: 'Not a 404', check: 'a missing/DRAFT view or unresolvable org slug is handled separately as a 404, never reaches this code — CMS_274 is only for genuine infra faults' },
    ],
  },
  CMS_277: {
    code: 'CMS_277',
    file: 'apps/web/src/app/%5Fpublic/sitemap.xml/route.ts',
    function: 'GET',
    severity: 'medium',
    recoverable: true,
    description: 'Public sitemap.xml build failed with an unexpected infra error (500): either resolvePublicCmsContext threw (DB outage during org resolution) or buildSiteIndex threw a non-ModuleError infra fault. Generic XML/JSON error, never a stack trace — matches CMS_274\'s anonymous-traffic contract exactly (this route sits behind the same public host gate as the page renderer).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — check apiLogger output for the real cause (DB outage, malformed CmsView row)' },
      { step: 'Not a 404', check: 'an unresolvable org slug is a 404, handled separately, never reaches this code' },
    ],
  },
  CMS_278: {
    code: 'CMS_278',
    file: 'apps/web/src/app/%5Fpublic/[[...slug]]/route.ts',
    function: 'GET',
    severity: 'low',
    recoverable: true,
    description: 'Public page request rejected (400): the constructed route path failed isValidPublicSlug (apps/web/src/lib/public-slug-validation.ts) — either over the CmsView.route DB column\'s own 500-char limit, missing its expected leading slash, or containing a control character (NUL and friends) that can never appear in a real authored route. Rejected BEFORE any DB call (Task #69) — not a system fault, a malformed/oversized/probing request.',
    diagnosis: [
      { step: 'Not a system fault', check: 'this is a client-input rejection, not an infra error — no DB call was made' },
      { step: 'Probing traffic', check: 'a request this malformed is far more likely to be a scanner/bot than a real link — no action needed unless volume is unusual' },
    ],
  },
};
