// ===========================================
// CMS ROUTE ERRORS (CMS_248-255, CMS_260-261, CMS_271-273)
// ===========================================
// Codes minted by the Wave-1/2/4 route work on the
// apps/web api/cms handlers, plus the agent-layer
// proposal codes (CMS_260/261) and page-assembly
// (CMS_271-273). The views/slots family lives in
// view-route-errors.ts, the Section Variations
// live-linking family lives in variation-route-errors.ts
// (both split out of this file, Task #79/W18C — route-
// family grouping), the asset-serve family lives in
// asset-route-errors.ts, and the public-serving family
// lives in public-route-errors.ts (both split out during
// Phase 2, Tasks #67/#69). Registered under the code the
// route/function ACTUALLY emits — one code, one failure
// mode. Merged into CMS_ERRORS by ../errors.ts.
// ===========================================
// ┌──────────────────────────────────────────┐
// │ NEXT FREE CMS_ ROUTE CODE: CMS_280       │
// │ Claiming a code? Take THIS number, bump  │
// │ the marker in the SAME commit, and add   │
// │ the registry entry with it. Two parallel │
// │ streams both guessing "next free" is how │
// │ the W2 CMS_254 double-mint happened.     │
// │ (247, 275, 276 live in asset-route-      │
// │ errors.ts. 274, 277, 278 live in         │
// │ public-route-errors.ts. 259, 262-268,    │
// │ 270, 279 live in view-route-errors.ts /  │
// │ variation-route-errors.ts. CMS_269 is    │
// │ RESERVED-UNUSED (Victor W10A's naming/   │
// │ id-card work never claimed it) — not a   │
// │ lost allocation, don't reuse it silently.│
// │ This marker tracks the NEXT FREE number  │
// │ across ALL five files, one sequence.)    │
// └──────────────────────────────────────────┘

import type { CmsErrorDef } from './types';

export const ROUTE_ERRORS: Record<string, CmsErrorDef> = {
  CMS_248: {
    code: 'CMS_248',
    file: 'packages/ordinatio-cms/src/api/feeds.ts',
    function: 'GET',
    severity: 'medium',
    recoverable: true,
    description: 'Public feed generation (RSS/JSON) failed (500).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — DB failure, org-resolution failure, or serializer throw; context.format names rss/json' },
      { step: 'Verify deployment org config', check: 'the public feeds route resolves its org from deployment config — a missing/inactive org fails here' },
    ],
  },
  CMS_249: {
    code: 'CMS_249',
    file: 'packages/ordinatio-cms/src/api/ai.ts',
    function: 'GET',
    severity: 'medium',
    recoverable: true,
    description: 'Public AI endpoint (identity/index/knowledge-pack/updates) failed (500).',
    diagnosis: [
      { step: 'Which endpoint?', check: 'context.endpoint — identity, index, knowledge-pack, or updates' },
      { step: 'Read the underlying error', check: 'context.error — DB failure, org-resolution failure, or payload assembly throw' },
    ],
  },
  CMS_250: {
    code: 'CMS_250',
    file: 'packages/ordinatio-cms/src/api/content.ts + content-detail.ts',
    function: 'GET / POST / PATCH',
    severity: 'medium',
    recoverable: true,
    description: 'Content route failed: list, create, get, update, or action (publish/archive/verify) hit an unexpected error (500).',
    diagnosis: [
      { step: 'Which verb failed?', check: 'the log line names it: "Failed to list/create/get/update content" or "Failed to perform action"' },
      { step: 'Read the underlying error', check: 'context.error — Prisma error code, connection failure, or a package-mutation ModuleError (its own CMS_1xx ref rides inside)' },
    ],
  },
  CMS_251: {
    code: 'CMS_251',
    file: 'apps/web/src/app/api/cms/knowledge/route.ts + knowledge/[slug]/route.ts',
    function: 'GET / PATCH',
    severity: 'medium',
    recoverable: true,
    description: 'Knowledge route failed: list, get-by-slug, or field update hit an unexpected error (500).',
    diagnosis: [
      { step: 'Which verb failed?', check: 'the log line names it: "Failed to list/get/update knowledge type(s)"' },
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure' },
    ],
  },
  CMS_252: {
    code: 'CMS_252',
    file: 'apps/web/src/app/api/cms/reviews/route.ts',
    function: 'GET',
    severity: 'medium',
    recoverable: true,
    description: 'Review-queue listing failed (500).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — the route aggregates pending/stale queues; a failure in either query lands here' },
    ],
  },
  CMS_253: {
    code: 'CMS_253',
    file: 'apps/web/src/app/api/cms/health/route.ts',
    function: 'GET',
    severity: 'medium',
    recoverable: true,
    description: 'Content-health summary failed (500).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — the summary runs several org-scoped counts; a failure in any lands here' },
    ],
  },
  CMS_254: {
    code: 'CMS_254',
    file: 'apps/web/src/app/api/cms/sections/route.ts',
    function: 'GET',
    severity: 'medium',
    recoverable: true,
    description: 'Section-catalog listing failed (500). (The W2 double-mint survivor: sections merged first and kept 254; templates renumbered to CMS_255.)',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — the catalog aggregates registered sections with a per-org preset groupBy; a failure in either lands here' },
    ],
  },
  CMS_255: {
    code: 'CMS_255',
    file: 'apps/web/src/app/api/cms/templates/route.ts',
    function: 'GET',
    severity: 'medium',
    recoverable: true,
    description: 'Template-catalog listing failed (500). (Renumbered from the W2 CMS_254 double-mint — sections/route.ts owns 254.)',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — registry listing plus per-template metadata assembly; the log line carries the same code + ref as the response' },
    ],
  },
  CMS_260: {
    code: 'CMS_260',
    file: 'packages/ordinatio-cms/src/agent/agent-proposals.ts',
    function: 'proposeNewContent',
    severity: 'high',
    recoverable: true,
    description: 'An agent new-content proposal failed to commit: the create/version/verification-event transaction hit an unexpected infrastructure error (500). This is NOT a duplicate slug — that conflict is split off to CMS_121/409 before this wrap. The transaction rolled back, so no partial artifact was written.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure; context.slug + context.organizationId name the attempted write' },
      { step: 'A duplicate slug is a different code', check: 'a slug already used for this contentType in this org surfaces as CMS_121/409 (user-correctable), not here — a CMS_260 means genuine infra failure, safe to retry once the cause clears' },
    ],
  },
  CMS_261: {
    code: 'CMS_261',
    file: 'packages/ordinatio-cms/src/agent/agent-proposals.ts',
    function: 'proposeContentUpdate',
    severity: 'high',
    recoverable: true,
    description: 'An agent content-update proposal failed to commit: the version-number mint exhausted its bounded P2002 retry, or the update transaction hit an unexpected infrastructure error (500). A missing/cross-org artifact is CMS_123, thrown before this wrap. The transaction rolled back, so no new version was written.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure; context.artifactId + context.organizationId name the target' },
      { step: 'Version-race exhaustion', check: 'the mint retries 3× on P2002 (concurrent version numbers colliding after a history gap); if all three collide it lands here — re-propose, the next attempt reads the settled max(version)+1' },
    ],
  },
  CMS_271: {
    code: 'CMS_271',
    file: 'packages/ordinatio-cms/src/api/page-assembly.ts',
    function: 'POST',
    severity: 'low',
    recoverable: true,
    description: 'Page-building-by-name refused (409, CONFIRM-DON\'T-GUESS, design rule 10): one or more section OR variation names in the request did not resolve to an exact match, so the WHOLE request is refused — NO page is created (all-or-nothing, no partial page). The response body carries a `refusals` list (each: index, kind section|variation, the query, and did-you-mean suggestions) so the AI/owner confirms rather than the system guessing a nearest match or inventing a section.',
    diagnosis: [
      { step: 'Unresolved name', check: 'context.refusals lists each miss — a section alias or variation name that has no exact (case/space-normalized) match in this org; surface the suggestions and re-ask' },
      { step: 'Not a fault', check: 'a 409 guiding the caller — nothing was written; resolve the names and re-POST' },
    ],
  },
  CMS_272: {
    code: 'CMS_272',
    file: 'packages/ordinatio-cms/src/api/page-assembly.ts',
    function: 'POST',
    severity: 'medium',
    recoverable: true,
    description: 'Page assembly hit an unexpected infra error (500): either the CmsView + live-linked slots create transaction failed, OR name resolution itself threw (e.g. the variations findMany failed) before completing. Distinct from the CMS_271 confirm-don\'t-guess refusal (a caller-input 409, an unresolved name) — CMS_272 is an infra fault, not a bad request.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — the write $transaction, or a DB failure during planPageAssembly resolution; a DB/connection failure in either lands here' },
      { step: 'Not a name problem', check: 'this is NOT an unresolved-name refusal (that is the 409 CMS_271) — it is infra; check the DB' },
    ],
  },
  CMS_273: {
    code: 'CMS_273',
    file: 'packages/ordinatio-cms/src/api/page-assembly.ts',
    function: 'POST',
    severity: 'low',
    recoverable: true,
    description: 'Assemble rejected: a page already exists at the resolved route for this organization (409, @@unique([route, organizationId]) → P2002). Surfaced as a friendly conflict, never a generic 500 — pick a different title/route and re-POST.',
    diagnosis: [
      { step: 'Route already taken', check: 'context.route is in use for this org — GET /api/cms/views lists existing routes; choose another title or pass an explicit route' },
      { step: 'User-facing', check: 'not a system fault — a naming collision the owner resolves' },
    ],
  },
};
