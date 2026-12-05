// ===========================================
// CMS VARIATION ROUTE ERRORS (CMS_262-268, CMS_270)
// ===========================================
// Split out of route-errors.ts (Task #79, W18C):
// every code minted by the Section Variations V2
// live-linking family — /sections/[type]/[presetId]
// edit/delete, variation-versions.ts, variation-
// delete.ts, and variation-revert.ts. Merged into
// CMS_ERRORS by ../errors.ts.
// no-test-ok — pure data (Record<string, CmsErrorDef>), no logic;
// field-level assertions live in errors.test.ts, same as every
// sibling registry file in this directory.
// ===========================================

import type { CmsErrorDef } from './types';

export const VARIATION_ROUTE_ERRORS: Record<string, CmsErrorDef> = {
  CMS_262: {
    code: 'CMS_262',
    file: 'packages/ordinatio-cms/src/api/variation-detail.ts',
    function: 'updateVariation',
    // A deliberate, tool-enforced business-rule refusal (design rule 9), not a
    // fault: 409, low severity. The system — not the AI's courtesy — gates the
    // dangerous shared-edit path.
    severity: 'low',
    recoverable: true,
    description: 'A shared-variation LOOK edit was refused because it was not blast-radius-confirmed (409). Editing a variation is World A: it changes every page live-linked to it. The variation is used on N pages, and the request either omitted confirmBlastRadius or sent a stale count that no longer matches the current page count. The 409 body carries blastRadius.pageCount + blastRadius.pages so the caller can re-submit an INFORMED confirmBlastRadius === current pageCount. FLAG-INDEPENDENT (#61): engages whenever the variation has ≥1 real live-link, regardless of the org\'s CMS_SECTION_VARIATIONS state — a variation that picked up live-links during a prior flag-ON period is still refused after the flag is turned off.',
    diagnosis: [
      { step: 'This is expected, not a fault', check: 'the variation is live-linked to ≥1 page; the tool requires an explicit, count-matching confirmation before applying a change everyone sees' },
      { step: 'Re-submit with the acknowledged count', check: 'set confirmBlastRadius to the blastRadius.pageCount value in the 409 body; a mismatch means the count changed since the caller last read it — re-read and re-confirm' },
    ],
  },
  CMS_263: {
    code: 'CMS_263',
    file: 'packages/ordinatio-cms/src/api/variation-detail.ts',
    function: 'removeVariation',
    // Symmetric with CMS_262 — deletion is as blast-radius-sensitive as an edit.
    severity: 'low',
    recoverable: true,
    description: 'A variation DELETE was refused because the variation is in use and the delete was not blast-radius-confirmed (409). A variation live-linked to N pages cannot be deleted without the same informed confirmation an edit requires (design rule 4, symmetric): the caller must send confirmBlastRadius === the current pageCount. The 409 body carries blastRadius.pageCount + blastRadius.pages. A confirmed delete INLINES each referencing slot (bakes the current look⊕words into slot.props, clears presetId) so no page is silently orphaned. FLAG-INDEPENDENT (#61): engages whenever the variation has ≥1 real live-link, regardless of the org\'s CMS_SECTION_VARIATIONS state; an unused variation (pageCount 0) always deletes without confirmation, on-flag or off.',
    diagnosis: [
      { step: 'This is expected, not a fault', check: 'the variation is still live-linked to ≥1 page — deleting it would change or orphan those pages' },
      { step: 'Re-submit with the acknowledged count', check: 'set confirmBlastRadius to the blastRadius.pageCount value; the confirmed delete inlines the look into each slot before removing the variation, so those pages render identically afterward' },
    ],
  },
  CMS_264: {
    code: 'CMS_264',
    file: 'packages/ordinatio-cms/src/variations/variation-versions.ts + variation-delete.ts',
    function: 'createPresetVersion / inlineAndDeleteVariation',
    severity: 'high',
    recoverable: true,
    description: 'A variation live-edit or inline-delete transaction failed to commit (500): the version-number mint exhausted its bounded P2002 retry, or the transaction hit an unexpected infrastructure error. The transaction rolled back, so no version was written and no slot was half-inlined. A missing/cross-org variation is CMS_265, thrown before this wrap.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure; context.presetId + context.organizationId name the target' },
      { step: 'Version-race exhaustion', check: 'the mint retries 3× on P2002 (concurrent version numbers colliding after a history gap); if all three collide it lands here — retry, the next attempt reads the settled max(version)+1' },
    ],
  },
  CMS_265: {
    code: 'CMS_265',
    file: 'packages/ordinatio-cms/src/variations/variation-versions.ts + variation-delete.ts',
    function: 'createPresetVersion / inlineAndDeleteVariation',
    severity: 'medium',
    recoverable: true,
    description: 'A versioned variation write/delete resolved its target preset org-scoped INSIDE the transaction and found nothing — a cross-org presetId behaves exactly like a nonexistent one, and a same-org id that vanished between the route pre-check and the in-tx read is a concurrent delete. Its OWN code (not CMS_264) so the diagnostic never lies about whether the failure was infra or not-found.',
    diagnosis: [
      { step: 'Cross-org or deleted', check: 'context.presetId + context.organizationId — the preset does not exist in this org; if the caller pre-checked it, another request deleted it in the race window' },
      { step: 'Re-read then retry', check: 'the variation is gone — the caller should re-list variations rather than retry the same id' },
    ],
  },
  CMS_266: {
    code: 'CMS_266',
    file: 'packages/ordinatio-cms/src/variations/variation-versions.ts',
    function: 'createPresetVersion',
    // Bad caller INPUT, not an infra failure — a 400, not a 500. Split from
    // CMS_264 (infra) so the diagnostic never conflates "the caller sent junk"
    // with "the database failed" (the CMS_150/155 lesson, applied to input).
    severity: 'low',
    recoverable: true,
    description: 'A versioned variation edit was rejected because its input was invalid (400): versionProps must be a plain object (the LOOK snapshot stored NOT NULL on the version). Distinct from CMS_264 (an infra/transaction failure, 500) — this is the caller passing a non-object, caught BEFORE the transaction.',
    diagnosis: [
      { step: 'Caller sent a non-object versionProps', check: 'context.error names the violated precondition; the route builds versionProps via splitLookWords so this only fires for a direct/extracted engine caller' },
      { step: 'User-facing — fix the payload', check: 'the LOOK must be a JSON object; arrays/null/primitives are rejected' },
    ],
  },
  CMS_267: {
    code: 'CMS_267',
    file: 'packages/ordinatio-cms/src/api/variation-detail.ts',
    function: 'updateVariation',
    severity: 'low',
    recoverable: true,
    description: 'A variation PATCH was rejected as an empty edit (400): the body carried neither props nor any metadata (name/description/sortOrder) — only confirmBlastRadius or nothing. Without this guard the handler would run no branch, re-fetch, and return 200 with the UNCHANGED row, falsely reporting a write. Registered in the SECTIONS namespace (replacing a borrowed cross-namespace CMS_VIEW_EMPTY_UPDATE).',
    diagnosis: [
      { step: 'Empty edit', check: 'the request supplied no mutating field; supply props, name, description, or sortOrder' },
      { step: 'Not a fault', check: 'a 400 guiding the caller — nothing was written, nothing is broken' },
    ],
  },
  CMS_268: {
    code: 'CMS_268',
    file: 'packages/ordinatio-cms/src/api/variations.ts',
    function: 'createVariation',
    severity: 'low',
    recoverable: true,
    description: 'Auto-naming exhaustion (409): the create path made NAMING_MAX_ATTEMPTS random "Adjective Animal" draws (with replacement — draws are not guaranteed distinct) and every one collided with an existing variation of this section type in this org (@@unique([sectionType, organizationId, name]) → P2002 each time). Surfaced instead of a silent 500 so the owner learns the (astronomically unlikely) name space is effectively full rather than seeing a generic failure.',
    diagnosis: [
      { step: 'Name space effectively full', check: 'this org has ~VARIATION_NAME_SPACE variations of ONE section type — verify via GET /api/cms/sections/[type]; prune unused variations' },
      { step: 'Not a data fault', check: 'nothing was written; the P2002 collisions rolled back each create attempt. If seen without a full space, check the generator is not returning a constant (variation-naming.ts)' },
    ],
  },
  CMS_270: {
    code: 'CMS_270',
    file: 'packages/ordinatio-cms/src/variations/variation-revert.ts',
    function: 'revertPresetToVersion',
    // Bad target (404), not infra (CMS_264/500) and not preset-not-found
    // (CMS_265): the variation exists in this org, but the requested version does
    // not. Distinct code so the diagnostic never conflates the three.
    severity: 'low',
    recoverable: true,
    description: 'A variation revert named a target version that does not exist for this variation (404). The presetId resolved org-scoped (so this is NOT CMS_265 variation-not-found), but no version row carries the requested version number — or that version\'s stored props is not a plain object (corrupt history). Its OWN code so "no such version" never reads as "no such variation" or an infra 500.',
    diagnosis: [
      { step: 'No such version', check: 'context.targetVersion is not in this preset\'s history — GET .../history lists the valid version numbers (metadata: number, who/when, note, which is live)' },
      { step: 'User-facing — pick from the history drawer', check: 'the version number was mis-typed or the drawer is stale; re-open it and choose a listed version' },
    ],
  },
};
