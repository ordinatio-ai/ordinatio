// ===========================================
// CMS PUBLISHER — ERROR REGISTRY (Rule 8)
// ===========================================
// Error codes CMS_309-CMS_330: CMS_309-311 for the publisher adapter registry
// (adapter-registry.ts, Task #83); CMS_312-318 for the publish engine
// (publish-engine.ts, publish-content-render.ts, Task #84 — 316-318 added
// during Task #84's own WorldClass remediation cycle 1); CMS_319-328 for
// Publisher API key authentication + HTTP routes (apps/web/src/lib/
// publisher-auth.ts, apps/web/src/app/api/publisher/**, Task #85 — 325-328
// added during Task #85's own WorldClass remediation cycle 1 — app-layer
// code, but the registry lives here per this package's existing
// convention: every CMS-domain error code lives in @ordinatio/cms, apps/web
// routes only ever CALL cmsError(), never define their own codes); CMS_330
// for the dashboard's own session-authenticated Web Authoring UI
// (apps/web/src/lib/publisher-dashboard-auth.ts, Task #87 — its own
// feature-flag-disabled code, deliberately distinct from CMS_328, which is
// CMS_PUBLISHER_API's — a WorldClass cycle-1 finding: reusing CMS_328 here
// made that code's registry file/function pointer false for this throw
// site and conflated two independently-toggleable flags under one
// description).
// Continues the template subsystem's allocation (CMS_300-CMS_308, see
// templates/errors.ts) — the next free code after this file is CMS_331.
// Pure data, no logic — exercised by ../errors.test.ts's CMS_309-328,330
// assertions (registry merge coverage) and each throwing function's own
// co-located test (each code's real throw path), not a co-located file for
// this file itself. Same precedent as templates/errors.ts.
// no-test-ok
// ===========================================

import type { CmsErrorDef } from '../errors/types';

export const PUBLISHER_ERRORS: Record<string, CmsErrorDef> = {
  CMS_311: {
    code: 'CMS_311',
    file: 'publisher/adapter-registry.ts',
    function: 'registerAdapter',
    severity: 'high',
    recoverable: false,
    description: 'A publisher adapter was registered with an empty id — it would collide with every other empty-id adapter and could never be reliably looked up',
    diagnosis: [
      { step: 'Check the adapter definition', check: 'every PublisherAdapter must set a real, non-empty id, e.g. "ordinatio-publisher", "neocities"' },
    ],
  },
  CMS_309: {
    code: 'CMS_309',
    file: 'publisher/adapter-registry.ts',
    function: 'registerAdapter',
    severity: 'high',
    recoverable: false,
    description: 'Two publisher adapters share the same id — the second registration is refused',
    diagnosis: [
      { step: 'Check the registering module', check: 'a module was imported twice, or two adapters declare the same id string' },
      { step: 'Check the id value', check: 'adapter ids must be globally unique across every registered adapter, e.g. "ordinatio-publisher", "neocities"' },
    ],
  },
  CMS_310: {
    code: 'CMS_310',
    file: 'publisher/adapter-registry.ts',
    function: 'getAdapter',
    severity: 'high',
    recoverable: false,
    description: 'Publisher adapter not found in registry',
    // Deliberately throws (Rule 8) rather than returning null, unlike this
    // package's other registries (getTemplate/getSection) — Task #83's own
    // acceptance criteria requires a lookup-miss to surface as a diagnosable
    // error, since a caller reaching for an unregistered destination adapter
    // is a real, actionable misconfiguration, not a routine fallback case.
    diagnosis: [
      { step: 'Check the adapter id', check: 'Verify the id matches a registered PublisherAdapter exactly (case-sensitive)' },
      { step: 'Check registration', check: 'Ensure the adapter module that calls registerAdapter() is imported before getAdapter() runs' },
    ],
  },
  CMS_312: {
    code: 'CMS_312',
    file: 'publisher/publish-engine.ts',
    function: 'requireOrganizationId',
    severity: 'high',
    recoverable: false,
    description: 'A publish-engine operation was called without organizationId — this engine only implements the Ordinatio-hosted destination, which requires a real tenant',
    diagnosis: [
      { step: 'Check the PublishContext', check: 'organizationId must be set for any destination handled by this engine (a local-only, non-Ordinatio-hosted publish should never reach publish-engine.ts at all)' },
    ],
  },
  CMS_313: {
    code: 'CMS_313',
    file: 'publisher/publish-engine.ts',
    function: 'createOrReplacePost',
    severity: 'high',
    recoverable: false,
    description: 'createOrReplacePost was called without PublishContext.route — an Ordinatio-hosted page has no public URL without one',
    diagnosis: [
      { step: 'Check the PublishContext', check: 'route must be set (e.g. "/notes/a-better-personal-web") for every Ordinatio-hosted publish; it is not derived automatically from ContentItem.id' },
    ],
  },
  CMS_314: {
    code: 'CMS_314',
    file: 'publisher/publish-content-render.ts',
    function: 'validateContentBlockUrls',
    severity: 'high',
    recoverable: false,
    description: 'A link or video ContentBlock has a URL with an unsafe scheme (only http/https and site-relative paths are accepted)',
    diagnosis: [
      { step: 'Check the ContentBlock url field', check: 'must start with "http://", "https://", or "/" — schemes like javascript:, data:, or file: are refused before rendering, never sanitized' },
    ],
  },
  CMS_315: {
    code: 'CMS_315',
    file: 'publisher/publish-engine.ts',
    function: 'deletePost',
    severity: 'medium',
    recoverable: true,
    description: 'deletePost was called for a contentItemId with no matching row in this organization',
    diagnosis: [
      { step: 'Check the contentItemId', check: 'must match a row previously created by createOrReplacePost for this exact organizationId — a cross-org id, a typo, or a post already deleted all produce this' },
    ],
  },
  CMS_316: {
    code: 'CMS_316',
    file: 'publisher/publish-engine.ts',
    function: 'createOrReplacePost',
    severity: 'high',
    recoverable: false,
    description: 'A publish-engine operation failed for an unexpected underlying reason (rendering, database, or infra failure) — wrapped into a diagnosable error rather than escaping raw',
    // WorldClass finding: createOrReplacePost/deletePost/publishSite/preview
    // previously only caught ModuleError instances they threw themselves and
    // rethrew anything else raw — including plain cmsError() objects thrown
    // by the reused render pipeline (renderer.ts's CMS_300/CMS_306, which
    // are NOT ModuleError instances) and genuine Prisma/DB failures. Every
    // catch in this file now wraps any non-ModuleError value into CMS_316,
    // matching validateConnection's own (already-correct) pattern.
    diagnosis: [
      { step: 'Check the wrapped context', check: 'the original error message/code is carried in this error\'s context.cause — inspect it to find the real underlying failure' },
    ],
  },
  CMS_317: {
    code: 'CMS_317',
    file: 'publisher/publish-content-render.ts',
    function: 'renderContentBlock',
    severity: 'high',
    recoverable: false,
    description: 'A ContentBlock in stored content has a type that does not match any of the 4 known variants (text/image/link/video)',
    // WorldClass finding: ContentItem.content is never runtime-validated
    // (content-item.ts's own doc comment disclaims this) — TypeScript's
    // exhaustive switch over the 4-member ContentBlock union proves nothing
    // at runtime against a value that was cast from opaque JSON (the DB
    // column, or a future untyped API body in Task #85). Before this fix, a
    // malformed block silently rendered the literal string "undefined" into
    // live page HTML instead of failing loudly.
    diagnosis: [
      { step: 'Check the stored content JSON', check: 'every block must have type: "text" | "image" | "link" | "video" — a 5th type, a typo, or a stale pre-schemaVersion-bump shape all produce this' },
    ],
  },
  CMS_318: {
    code: 'CMS_318',
    file: 'publisher/publish-engine.ts',
    function: 'createOrReplacePost',
    severity: 'high',
    recoverable: true,
    description: 'This route is already claimed by a different published post in this site — routes must be unique per (organizationId, siteId)',
    // WorldClass finding: the schema's CmsPublisherPost model had no
    // uniqueness constraint on route at all — two different ContentItem ids
    // could silently both claim the same public URL, with buildPublisherSiteIndex
    // then listing the route twice. Fixed with a real DB-level
    // @@unique([organizationId, siteId, route]) constraint (Prisma P2002 on
    // violation); this code translates that raw P2002 into a diagnosable,
    // actionable refusal — matching this module's existing P2002-translation
    // precedent (CMS_237, sections preset name conflicts).
    diagnosis: [
      { step: 'Check the route value', check: 'pick a different route, or if this really is a republish of the SAME content, use the SAME contentItemId as the original post (createOrReplacePost upserts on id, not route)' },
    ],
  },
  CMS_319: {
    code: 'CMS_319',
    file: 'apps/web/src/lib/publisher-auth.ts',
    function: 'resolvePublisherApiKey',
    severity: 'medium',
    recoverable: true,
    description: 'The Publisher API request is missing its x-api-key header',
    diagnosis: [
      { step: 'Check the request headers', check: 'every Publisher API endpoint requires a real x-api-key header — there is no session/cookie fallback for this surface' },
    ],
  },
  CMS_320: {
    code: 'CMS_320',
    file: 'apps/web/src/lib/publisher-auth.ts',
    function: 'resolvePublisherApiKey',
    severity: 'high',
    recoverable: true,
    description: 'The provided Publisher API key is invalid, expired, or disabled',
    // WorldClass finding (Task #85 cycle 1): this description previously
    // also said "or rate-limited," conflating a genuinely bad key with
    // better-auth's own distinct RATE_LIMITED result — a rate-limited key
    // now gets its own code (CMS_327) since the two call for opposite
    // caller behavior (re-provision vs. back off and retry).
    diagnosis: [
      { step: 'Check the key value', check: 'confirm the raw key was copied correctly at issuance — it is shown ONLY once and cannot be recovered' },
      { step: 'Check key lifecycle', check: 'a key expires 90 days after issuance (scripts/create-publisher-api-key.ts) and can be disabled — mint a new one via that script' },
    ],
  },
  CMS_321: {
    code: 'CMS_321',
    file: 'apps/web/src/lib/publisher-auth.ts',
    function: 'resolvePublisherApiKey',
    severity: 'high',
    recoverable: false,
    description: 'The Publisher API key resolved successfully but its metadata is missing or malformed — organizationId and siteId must both be non-empty strings',
    // A structurally-invalid key is an operator error (a key minted outside
    // scripts/create-publisher-api-key.ts, or the metadata JSON was
    // hand-edited), not a caller-facing "your credentials are wrong"
    // problem — surfaced as its own code so this class is never confused
    // with CMS_320's genuinely-invalid-credential case.
    diagnosis: [
      { step: 'Check the key\'s metadata', check: 'must be exactly {organizationId: string, siteId: string} — re-mint the key via scripts/create-publisher-api-key.ts rather than hand-editing metadata' },
    ],
  },
  CMS_322: {
    code: 'CMS_322',
    file: 'apps/web/src/lib/publisher-auth.ts',
    function: 'resolvePublisherApiKey',
    severity: 'high',
    recoverable: false,
    description: 'The Publisher API key resolves to an organization that is deactivated',
    diagnosis: [
      { step: 'Check the organization', check: 'organizationId from the key metadata has isActive: false — this key cannot be used until the organization is reactivated' },
    ],
  },
  CMS_323: {
    code: 'CMS_323',
    file: 'apps/web/src/lib/publisher-auth.ts',
    function: 'resolvePublisherApiKey',
    severity: 'high',
    recoverable: false,
    description: 'The Publisher API key resolves to an organizationId that no longer exists',
    diagnosis: [
      { step: 'Check the organization', check: 'the organization referenced in this key\'s metadata was deleted after the key was issued — revoke this key and mint a new one for a real organization' },
    ],
  },
  CMS_324: {
    code: 'CMS_324',
    file: 'apps/web/src/lib/publisher-auth.ts',
    function: 'resolvePublisherApiKey',
    severity: 'high',
    recoverable: true,
    description: 'The Publisher API request failed for an infrastructure reason (not a genuinely invalid key or malformed request)',
    // Distinct from CMS_320 on purpose: CMS_320 means the key itself was
    // cleanly rejected; CMS_324 means something in the resolution PATH
    // threw (a DB outage resolving the organization, a getTenantDb
    // failure, or — rarely — the verification call itself).
    // WorldClass finding (Task #85 cycle 1): better-auth@1.4.18's own
    // verify-api-key.mjs internally catches every exception from key
    // verification (including a real DB outage) and returns
    // {valid:false, error:{code:'INVALID_API_KEY'}} rather than rethrowing
    // — verified against the installed library's real source. This means a
    // DB outage occurring DURING key verification will almost always
    // surface as CMS_320, not CMS_324, today — a known, disclosed
    // limitation of relying on that call, not a bug in this file. CMS_324
    // has a genuinely reachable path for infra failures that occur AFTER
    // verification succeeds (the organization lookup, getTenantDb).
    diagnosis: [
      { step: 'Check server logs for the wrapped cause', check: 'this ref\'s context.cause carries the underlying exception message' },
      { step: 'Retry', check: 'a transient infra failure — safe to retry after a short backoff, unlike a genuinely invalid key' },
    ],
  },
  CMS_326: {
    code: 'CMS_326',
    file: 'apps/web/src/lib/publisher-response.ts',
    function: 'validationFailedResponse',
    severity: 'medium',
    recoverable: true,
    description: 'The Publisher API request body failed schema validation',
    // WorldClass finding (Task #85 cycle 2): file/function previously
    // pointed at the calling route handlers instead of this code's actual
    // throw site — Rule 8's registry contract exists so a ref jumps a
    // developer straight to the real code, not just its callers.
    diagnosis: [
      { step: 'Check the response body\'s details field', check: 'lists every field that failed validation and why, from Zod\'s own issue format' },
    ],
  },
  CMS_325: {
    code: 'CMS_325',
    file: 'apps/web/src/lib/publisher-response.ts',
    function: 'malformedJsonResponse',
    severity: 'medium',
    recoverable: true,
    description: 'The Publisher API request body could not be parsed as JSON',
    // WorldClass finding (Task #85 cycle 2): same file/function fix as
    // CMS_326 above.
    diagnosis: [
      { step: 'Check the request Content-Type and body', check: 'must be a valid JSON document — this is checked before any schema validation' },
    ],
  },
  CMS_327: {
    code: 'CMS_327',
    file: 'apps/web/src/lib/publisher-auth.ts',
    function: 'resolvePublisherApiKey',
    severity: 'medium',
    recoverable: true,
    description: 'This API key is valid but is currently rate-limited by its own per-key request limit',
    // Distinct from CMS_320 on purpose (WorldClass finding, Task #85 cycle
    // 1): better-auth's per-key limiter reports a specific 'RATE_LIMITED'
    // error code, separate from a genuinely invalid/expired/disabled key —
    // conflating the two into one generic "your credentials are wrong"
    // response gives a well-behaved integrator the wrong signal (stop and
    // re-provision) instead of the right one (back off and retry).
    diagnosis: [
      { step: 'Wait and retry', check: 'this key\'s own request quota resets on a fixed window (apps/web/src/lib/auth.ts\'s apiKey() rateLimit config) — no action needed beyond backing off' },
    ],
  },
  CMS_328: {
    code: 'CMS_328',
    file: 'apps/web/src/lib/publisher-auth.ts',
    function: 'resolvePublisherApiKey',
    severity: 'high',
    recoverable: false,
    description: 'The Publisher API is not enabled for this organization',
    diagnosis: [
      { step: 'Check the organization\'s feature flags', check: 'CMS_PUBLISHER_API must be enabled for this organizationId (Organization.features) — this is a deliberate per-org opt-in, not a bug' },
    ],
  },
  CMS_330: {
    code: 'CMS_330',
    file: 'apps/web/src/lib/publisher-dashboard-auth.ts',
    function: 'resolvePublisherDashboardAuth',
    severity: 'high',
    recoverable: false,
    description: 'The Web Authoring UI is not enabled for this organization',
    // Distinct code from CMS_328 on purpose (WorldClass finding, Task #87
    // cycle 1): CMS_328 already has its own registry entry describing
    // CMS_PUBLISHER_API (the EXTERNAL x-api-key surface) and its own throw
    // site (publisher-auth.ts). Reusing CMS_328 here made this file's/
    // function's pointer false for the dashboard's throw site, and
    // conflated two genuinely separate, independently-toggleable flags
    // (CMS_PUBLISHER_API vs CMS_PUBLISHER_UI) under one description.
    diagnosis: [
      { step: 'Check the organization\'s feature flags', check: 'CMS_PUBLISHER_UI must be enabled for this organizationId (Organization.features) — this is a deliberate per-org opt-in, separate from CMS_PUBLISHER_API' },
    ],
  },
};
