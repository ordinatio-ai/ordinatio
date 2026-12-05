// ===========================================
// CMS VIEW ROUTE ERRORS (CMS_246, CMS_256-259,
// CMS_VIEW_* literal-named codes, CMS_VIEW_TEMPLATE_UNKNOWN)
// ===========================================
// Split out of route-errors.ts along two independent lines that both
// landed on this filename: (1) Task #79/W18C's numeric CMS_246/256-259
// codes for the /views and /views/[id]/slots route family (page create,
// section add/reorder/remove, master-lock refusal), and (2) the earlier
// Rule-8 migration's CMS_VIEW_* literal-named codes for the /views/[id]
// route family's Rule-1 split GET/PATCH/POST verb files (view-get.ts,
// view-patch.ts, view-post.ts) plus preview/[id]/route.ts. Reconciled
// during the cms-window → main merge (2026-07-28) — both sets are real,
// disjoint, and now live together here. Merged into CMS_ERRORS by
// ../errors.ts.
// no-test-ok — pure data (Record<string, CmsErrorDef>), no logic;
// field-level assertions live in errors.test.ts, same as every
// sibling registry file in this directory.
// ===========================================

import type { CmsErrorDef } from './types';

export const VIEW_ROUTE_ERRORS: Record<string, CmsErrorDef> = {
  CMS_246: {
    code: 'CMS_246',
    file: 'apps/web/src/app/api/cms/views/route.ts',
    function: 'POST',
    severity: 'low',
    recoverable: true,
    description: 'A page with this route already exists for this organization (unique constraint) — surfaced as a 409, never a generic 500.',
    diagnosis: [
      { step: 'Check uniqueness', check: '@@unique([route, organizationId]) on CmsView — fired by the pre-check or a P2002 race whose meta.target includes "route"' },
      { step: 'User-facing — pick a different route, or edit the existing page', check: 'n/a, not a system fault' },
    ],
  },
  CMS_256: {
    code: 'CMS_256',
    file: 'packages/ordinatio-cms/src/api/slot-add.ts',
    function: 'POST',
    severity: 'medium',
    recoverable: true,
    description: 'Adding a section to a page failed for a reason other than not-found/validation (500). Refs are minted in-route (ms granularity), not via cmsError. (Renumbered from route-literal CMS_SLOT_ADD in W3.)',
    diagnosis: [
      { step: 'Read the server log', check: 'the route logs the raw error with this code + ref + organizationId + userId' },
      { step: 'Transaction check', check: 'the add runs inside $transaction — a failure leaves no partial slot' },
    ],
  },
  CMS_257: {
    code: 'CMS_257',
    file: 'packages/ordinatio-cms/src/api/slot-reorder.ts',
    function: 'PATCH',
    severity: 'medium',
    recoverable: true,
    description: 'Reordering page sections failed for a reason other than not-found/validation (500). Refs are minted in-route (ms granularity), not via cmsError. (Renumbered from route-literal CMS_SLOT_REORDER in W3.)',
    diagnosis: [
      { step: 'Read the server log', check: 'the route logs the raw error with this code + ref + organizationId + userId' },
      { step: 'Transaction check', check: 'the reorder runs inside $transaction — a failure leaves the original order intact' },
    ],
  },
  CMS_258: {
    code: 'CMS_258',
    file: 'packages/ordinatio-cms/src/api/slot-remove.ts',
    function: 'DELETE',
    severity: 'medium',
    recoverable: true,
    description: 'Removing a page section failed for a reason other than not-found (500). Refs are minted in-route (ms granularity), not via cmsError. (Renumbered from route-literal CMS_SLOT_REMOVE in W3.)',
    diagnosis: [
      { step: 'Read the server log', check: 'the route logs the raw error with this code + ref + organizationId + userId' },
      { step: 'Concurrent-delete race', check: 'a mid-race concurrent delete correctly 404s instead of landing here (P2025 is handled)' },
    ],
  },
  CMS_259: {
    code: 'CMS_259',
    file: 'packages/ordinatio-cms/src/api/view-update.ts + packages/ordinatio-cms/src/api/view-lifecycle.ts + packages/ordinatio-cms/src/api/slot-support.ts',
    function: 'PATCH (slot props) / POST / PATCH / DELETE',
    // A deliberate business-rule refusal, not a failure: 409, and low
    // severity (nothing is broken — the caller is guided to the safe path).
    severity: 'low',
    recoverable: true,
    description: 'A locked/master view refused a content- OR lifecycle-mutating write (409). A view is locked when its route === `/_guide` (the canonical master) OR its isLocked column is true (any explicitly locked view); the refusal covers slot-props PATCH, lifecycle POST, and the slots add/reorder/delete. The message names the safe path: create a variation instead. FLAG-INDEPENDENT: engages regardless of the CMS_SECTION_VARIATIONS feature state (design rule 1 / guardrail 1: the master is un-editable by construction, so no AI can damage the shared template — not something a flag toggle should be able to bypass).',
    diagnosis: [
      { step: 'This is expected, not a fault', check: 'the target view is locked — route === /_guide (the canonical master) OR isLocked === true (any explicitly locked view) — editing it is refused by design' },
      { step: 'User-facing — create a variation', check: 'customize a NAMED VARIATION of the section, never the master; see docs/CMS_VARIATIONS_DESIGN.md' },
    ],
  },
  CMS_279: {
    code: 'CMS_279',
    file: 'packages/ordinatio-cms/src/api/view-update.ts',
    function: 'PATCH',
    severity: 'low',
    recoverable: true,
    description: 'A page edit set a section transition (transitionIn or transitionOut) to something this section does not accept (400). Nothing was saved.',
    diagnosis: [
      { step: 'Read the response', check: 'it names the field, and lists the words this section accepts in "allowed"' },
      { step: 'Check the section type', check: 'a calm section (questions and answers) accepts only the plain moves; the top bar and the bottom bar accept none. getSectionFieldSchema(component).transitions lists the words per section' },
      { step: 'To clear a pick', check: 'leave the field out, or send an empty string' },
    ],
  },
  CMS_VIEW_NOT_FOUND: {
    code: 'CMS_VIEW_NOT_FOUND',
    file: 'packages/ordinatio-cms/src/api/view-detail.ts + packages/ordinatio-cms/src/api/view-update.ts + packages/ordinatio-cms/src/api/view-lifecycle.ts + packages/ordinatio-cms/src/api/slot-support.ts + preview/[id]/route.ts',
    function: 'GET / PATCH / POST',
    severity: 'low',
    recoverable: true,
    description: 'The requested CmsView does not exist, or exists in a different organization (404) — the org-scoped lookup returned nothing. Cross-org access is indistinguishable from nonexistent by design (never a 403, which would confirm the row exists elsewhere).',
    diagnosis: [
      { step: 'Cross-org or deleted', check: 'context.viewId + context.organizationId — the view is not owned by this org, or vanished between an earlier check and this read (concurrent delete)' },
      { step: 'Not a fault', check: 'a normal 404 — no system error, nothing to fix unless the id was expected to resolve' },
    ],
  },
  CMS_VIEW_SLOT_NOT_FOUND: {
    code: 'CMS_VIEW_SLOT_NOT_FOUND',
    file: 'packages/ordinatio-cms/src/api/view-update.ts + packages/ordinatio-cms/src/api/slot-support.ts',
    function: 'PATCH / DELETE',
    severity: 'low',
    recoverable: true,
    description: 'The requested CmsViewSlot does not exist under this view, or the view is not owned by this organization (404). Fires from the pre-write ownership check AND from the in-transaction updateMany/deleteMany count===0 branch (a slot deleted between the two) — both the reorder (PATCH) and remove (DELETE) verbs on packages/ordinatio-cms/src/api/slot-support.ts throw this code.',
    diagnosis: [
      { step: 'Cross-org, wrong view, or deleted', check: 'context.slotId + context.viewId + context.organizationId' },
      { step: 'Concurrent-delete race', check: 'if the pre-check passed but this still fires, the slot was removed mid-request — safe, no partial write' },
    ],
  },
  CMS_SLOT_LINKED_WRITE_REFUSED: {
    code: 'CMS_SLOT_LINKED_WRITE_REFUSED',
    file: 'packages/ordinatio-cms/src/api/view-update.ts',
    function: 'PATCH',
    severity: 'low',
    recoverable: true,
    description: 'A real, non-empty `data` write was refused (409) on a slot CURRENTLY live-linked to a variation (presetId set), sent without also explicitly stating presetId in the same request. Writing data onto a linked slot would silently shadow the live-link look+content merge from then on, breaking the World-A promise that editing a shared variation updates every page linked to it — the exact bug class slot-card.tsx (Task #104) already prevents in the regular editor UI, now also enforced server-side (defense-in-depth, Batch 12 Task #164) so a second write surface (the visual live-edit editor, Tasks #160/#161) cannot silently reintroduce it.',
    diagnosis: [
      { step: 'Caller tried to save content on a linked slot', check: 'context.presetId — the slot\'s current live link; this write never happened' },
      { step: 'User-facing — unlink first, or edit the variation itself', check: 'send {slotId, presetId: null, data} in the SAME request to unlink-and-restore (useSlotPatch.unlinkPreset), or edit the shared variation directly so every linked page updates together' },
    ],
  },
  CMS_VIEW_EMPTY_UPDATE: {
    code: 'CMS_VIEW_EMPTY_UPDATE',
    file: 'packages/ordinatio-cms/src/api/view-update.ts',
    function: 'PATCH',
    severity: 'low',
    recoverable: true,
    description: 'A slot PATCH supplied none of `data`/`presetId`/`content` (and no page-level `customCss` either) (400) — without this guard the handler would no-op and return 200, falsely reporting a write that never happened.',
    diagnosis: [
      { step: 'Caller sent an empty update', check: 'supply data, presetId, or content with slotId, or customCss alone, in the request body' },
      { step: 'Not a fault', check: 'nothing was written; this guides the caller to a valid body' },
    ],
  },
  CMS_VIEW_LIST: {
    code: 'CMS_VIEW_LIST',
    file: 'packages/ordinatio-cms/src/api/views.ts',
    function: 'listViews',
    severity: 'medium',
    recoverable: true,
    description: 'Listing a site\'s pages failed (500).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — storage error code or connection failure; find the log entry with this ref' },
    ],
  },
  CMS_VIEW_CREATE: {
    code: 'CMS_VIEW_CREATE',
    file: 'packages/ordinatio-cms/src/api/views.ts',
    function: 'createView',
    severity: 'medium',
    recoverable: true,
    description: 'Creating a page failed for a reason other than its address being taken (500). A taken address is CMS_246; an unknown template is CMS_VIEW_TEMPLATE_UNKNOWN.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — storage error code, connection failure, or an unreadable request body' },
      { step: 'A uniqueness error that is not about the address', check: 'the page\'s sections have their own uniqueness rule; a clash there lands here on purpose, not as CMS_246' },
    ],
  },
  CMS_VIEW_GET: {
    code: 'CMS_VIEW_GET',
    file: 'packages/ordinatio-cms/src/api/view-detail.ts',
    function: 'getView',
    severity: 'medium',
    recoverable: true,
    description: 'Fetching a single CmsView failed for a reason other than not-found (500).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure; the log line carries organizationId + userId' },
    ],
  },
  CMS_VIEW_UPDATE: {
    code: 'CMS_VIEW_UPDATE',
    file: 'packages/ordinatio-cms/src/api/view-update.ts',
    function: 'PATCH',
    severity: 'medium',
    recoverable: true,
    description: 'Updating a CmsView slot failed for a reason other than not-found/validation (500). The slot-write + view-touch run inside one $transaction, so a failure here leaves no partial write.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure' },
      { step: 'Transaction check', check: 'the write is atomic — a failure here means nothing committed, not a half-applied update' },
    ],
  },
  CMS_VIEW_ACTION: {
    code: 'CMS_VIEW_ACTION',
    file: 'packages/ordinatio-cms/src/api/view-lifecycle.ts',
    function: 'POST',
    severity: 'medium',
    recoverable: true,
    description: 'A CmsView lifecycle action (publish/archive/draft) failed for a reason other than not-found/validation (500).',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure; context carries the requested action' },
    ],
  },
  CMS_VIEW_TEMPLATE_UNKNOWN: {
    code: 'CMS_VIEW_TEMPLATE_UNKNOWN',
    file: 'apps/web/src/app/api/cms/views/route.ts',
    function: 'POST',
    severity: 'low',
    recoverable: true,
    description: 'Page create rejected: the requested template is not registered — a typo would otherwise silently create a blank, slotless page (400).',
    diagnosis: [
      { step: 'User-facing — pick a template from the list', check: 'the 400 body carries validValues (listTemplates() ids)' },
      { step: 'If the template SHOULD exist', check: 'verify it is listed in the templates of the active theme (packages/ordinatio-cms src/themes)' },
    ],
  },
  CMS_VIEW_ASSET_PUBLISH_FAILED: {
    code: 'CMS_VIEW_ASSET_PUBLISH_FAILED',
    file: 'packages/ordinatio-cms/src/api/publish-assets.ts',
    function: 'markReferencedAssetsPublic',
    severity: 'medium',
    recoverable: true,
    description: 'A page publish succeeded (status is VERIFIED), but marking its referenced assets isPublic:true failed or the page could not be resolved (buildPageData returned null). The page IS live; its images may still 401 for anonymous visitors until this is retried. Deliberately does NOT fail or roll back the publish response — Rule 8-logged here instead, not silently swallowed.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code, buildPageData rethrow (CMS_238/239), or connection failure; context carries pageRoute + organizationId' },
      { step: 'Recovery', check: 'either re-run the publish action (idempotent — re-triggers this same hook), or run the CMS-17 backfill script (packages/database/scripts/backfill-cms-asset-visibility.ts) which reconciles every VERIFIED view, not just this one' },
      { step: 'Not a data-loss event', check: 'the page content itself is unaffected; only the isPublic flag on its assets is stuck false until retried' },
    ],
  },
};
