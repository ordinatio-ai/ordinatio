// ===========================================
// FAQ ROUTE ERRORS (CMS_331-337, CMS_FAQ_NOT_FOUND, CMS_FAQ_REORDER_NOT_FOUND)
// ===========================================
// Task #111 (AI FAQ Assistant, Batch 8): registry entries for
// apps/web/src/app/api/cms/faq/route.ts,
// apps/web/src/app/api/cms/faq/[id]/route.ts, and
// apps/web/src/app/api/cms/faq/reorder/route.ts. Task #112 adds CMS_336/337
// for apps/web/src/app/api/cms/faq/match/route.ts (the public matcher
// route). Task #115 adds CMS_338-340 + CMS_FAQ_UNANSWERED_NOT_FOUND for the
// unanswered-questions queue (_lib/log-unanswered-question.ts,
// unanswered/route.ts, unanswered/[id]/route.ts). Numbering continues from
// CMS_330 (the highest registered numeric code as of Task #111 — see
// ../errors.ts's own banner). Merged into CMS_ERRORS by ../errors.ts.
// no-test-ok — pure data (Record<string, CmsErrorDef>), no logic;
// field-level assertions live in errors.test.ts, same as every sibling
// registry file in this directory.
// ===========================================

import type { CmsErrorDef } from './types';

export const FAQ_ROUTE_ERRORS: Record<string, CmsErrorDef> = {
  CMS_331: {
    code: 'CMS_331',
    file: 'apps/web/src/app/api/cms/faq/route.ts',
    function: 'GET',
    severity: 'medium',
    recoverable: true,
    description: 'Listing FAQ entries failed for a reason other than auth/validation (500).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure; the log line carries organizationId + userId' },
    ],
  },
  CMS_332: {
    code: 'CMS_332',
    file: 'apps/web/src/app/api/cms/faq/route.ts',
    function: 'POST',
    severity: 'medium',
    recoverable: true,
    description: 'Creating an FAQ entry failed for a reason other than validation (500).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure; the log line carries organizationId + userId' },
    ],
  },
  CMS_333: {
    code: 'CMS_333',
    file: 'apps/web/src/app/api/cms/faq/[id]/faq-patch.ts',
    function: 'PATCH',
    severity: 'medium',
    recoverable: true,
    description: 'Updating an FAQ entry failed for a reason other than not-found/validation (500).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure' },
    ],
  },
  CMS_334: {
    code: 'CMS_334',
    file: 'apps/web/src/app/api/cms/faq/[id]/faq-delete.ts',
    function: 'DELETE',
    severity: 'medium',
    recoverable: true,
    description: 'Deleting an FAQ entry failed for a reason other than not-found (500).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure' },
      { step: 'Concurrent-delete race', check: 'a mid-race concurrent delete correctly 404s instead of landing here (count===0 is handled)' },
    ],
  },
  CMS_335: {
    code: 'CMS_335',
    file: 'apps/web/src/app/api/cms/faq/reorder/route.ts',
    function: 'PATCH',
    severity: 'medium',
    recoverable: true,
    description: 'Reordering FAQ entries failed for a reason other than not-found/validation (500). Runs inside $transaction — a failure leaves the original order intact.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure' },
      { step: 'Transaction check', check: 'the reorder runs inside $transaction — a failure here means nothing committed, not a partial reorder' },
    ],
  },
  CMS_336: {
    code: 'CMS_336',
    file: 'apps/web/src/app/api/cms/faq/match/call-matcher.ts',
    function: 'callFaqMatcher',
    severity: 'high',
    recoverable: true,
    description: 'The Laya matcher service (Railway) failed in some way short of the route\'s own generic catch — unreachable, timed out, returned a non-OK status, returned an unparseable body, or returned a body that failed schema validation. The visitor-facing response still degrades gracefully to "no confident match" in every one of these cases — this code is for server-side diagnosis only, never surfaced to the visitor.',
    diagnosis: [
      { step: 'Check the Railway service', check: 'confirm the faq-matcher service is deployed and healthy (GET its /health endpoint directly)' },
      { step: 'Check FAQ_MATCHER_URL', check: 'confirm the env var points at the real, current Railway service URL' },
      { step: 'Read the underlying error', check: 'context.error distinguishes unreachable/timeout vs non-OK status vs unparseable body vs failed shape validation — read it before assuming which one occurred' },
      { step: 'Not visitor-facing', check: 'the route returns a normal 200 with matched:false regardless — this ref is for the server log only' },
    ],
  },
  CMS_337: {
    code: 'CMS_337',
    // Two files, not one — Task #113 added ../ask/route.ts's own outer
    // catch throwing this same code for the identical class of fault
    // (unexpected backend error entirely outside the matcher-service call
    // itself). Kept as ONE registry entry, not split into two codes, since
    // both routes' catch blocks mean the exact same thing diagnostically —
    // only the response SHAPE differs (JSON 200 vs an HTML fallback reply),
    // which is not what this code classifies. `+`-joined multi-file format
    // matches this registry's own existing precedent (see CMS_FAQ_NOT_FOUND
    // below).
    file: 'apps/web/src/app/api/cms/faq/match/route.ts + apps/web/src/app/api/cms/faq/ask/route.ts',
    function: 'POST',
    severity: 'medium',
    recoverable: true,
    description: 'The FAQ match/ask request failed for a reason entirely outside the matcher-service call itself (500) — e.g. a Prisma error loading this org\'s FaqEntry rows. Any failure of the matcher-service call itself (unreachable, non-OK, unparseable body, bad shape) is CMS_336, not this code, and never reaches this 500 path.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure' },
    ],
  },
  CMS_FAQ_NOT_FOUND: {
    code: 'CMS_FAQ_NOT_FOUND',
    file: 'apps/web/src/app/api/cms/faq/[id]/faq-get.ts + faq-patch.ts + faq-delete.ts',
    function: 'GET / PATCH / DELETE',
    severity: 'low',
    recoverable: true,
    description: 'The requested FaqEntry does not exist, or exists in a different organization (404) — the org-scoped lookup returned nothing. Cross-org access is indistinguishable from nonexistent by design (never a 403, which would confirm the row exists elsewhere).',
    diagnosis: [
      { step: 'Cross-org or deleted', check: 'context.faqId + context.organizationId — the entry is not owned by this org, or vanished between an earlier check and this read (concurrent delete)' },
      { step: 'Not a fault', check: 'a normal 404 — no system error, nothing to fix unless the id was expected to resolve' },
    ],
  },
  CMS_FAQ_REORDER_NOT_FOUND: {
    code: 'CMS_FAQ_REORDER_NOT_FOUND',
    file: 'apps/web/src/app/api/cms/faq/reorder/route.ts',
    function: 'PATCH',
    severity: 'low',
    recoverable: true,
    description: 'A reorder payload named an FAQ entry id that does not belong to this organization (404) — the updateMany matched 0 rows for that id, so the whole reorder is rejected rather than silently applying a partial order.',
    diagnosis: [
      { step: 'Cross-org, wrong id, or deleted', check: 'context.faqId + context.organizationId' },
      { step: 'Not a fault', check: 'nothing was written; the transaction rolled back and the original order is intact' },
    ],
  },
  CMS_338: {
    code: 'CMS_338',
    file: 'apps/web/src/app/api/cms/faq/_lib/log-unanswered-question.ts',
    function: 'logUnansweredQuestion',
    severity: 'medium',
    recoverable: true,
    description: 'Writing an unmatched question to FaqUnansweredQuestion failed (upsert error). Deliberately best-effort and NEVER thrown to the caller — a visitor who just asked a real question must still get their real answer or fallback reply regardless of whether this telemetry write succeeds. This code is for server-side diagnosis only: a persistent failure here means the unanswered-questions queue (Task #115) is silently under-counting real visitor misses, not that any visitor-facing request failed.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure' },
      { step: 'Not visitor-facing', check: 'the real match/fallback result still returns from loadFaqEntriesAndMatch regardless — this ref never reaches the visitor' },
    ],
  },
  CMS_339: {
    code: 'CMS_339',
    file: 'apps/web/src/app/api/cms/faq/unanswered/route.ts',
    function: 'GET',
    severity: 'medium',
    recoverable: true,
    description: 'Listing unanswered FAQ questions failed for a reason other than auth/feature-flag (500).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure' },
    ],
  },
  CMS_340: {
    code: 'CMS_340',
    file: 'apps/web/src/app/api/cms/faq/unanswered/[id]/route.ts',
    function: 'PATCH',
    severity: 'medium',
    recoverable: true,
    description: 'Dismissing an unanswered FAQ question failed for a reason other than not-found (500).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure' },
    ],
  },
  CMS_FAQ_UNANSWERED_NOT_FOUND: {
    code: 'CMS_FAQ_UNANSWERED_NOT_FOUND',
    file: 'apps/web/src/app/api/cms/faq/unanswered/[id]/route.ts',
    function: 'PATCH',
    severity: 'low',
    recoverable: true,
    description: 'The requested FaqUnansweredQuestion does not exist, belongs to a different organization, or was already dismissed (404) — the org-scoped updateMany matched 0 rows. Cross-org access is indistinguishable from nonexistent by design, matching CMS_FAQ_NOT_FOUND\'s own convention; an already-dismissed row 404ing on a second dismiss attempt is expected, idempotent-adjacent behavior, not a bug.',
    diagnosis: [
      { step: 'Cross-org, wrong id, or already dismissed', check: 'context.unansweredId + context.organizationId' },
      { step: 'Not a fault', check: 'a normal 404 — no system error' },
    ],
  },
};
