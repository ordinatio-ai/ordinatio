# @ordinatio/cms — Architectural Compliance

## Current Status (Phase 2 — April 7, 2026)

| # | Rule | Status | Notes |
|---|------|--------|-------|
| 1 | Small Files (150-400) | **PASS** | errors.ts split into 4 files. Largest service: artifact-mutations.ts (257). Largest page: health/page.tsx (247). |
| 2 | Human Headers | **PASS** | Every file has plain English header block. |
| 3 | Layers Down Only | **PASS** | schemas → types, mutations → errors. Pages → components → config. |
| 4 | Feature Flags | **PASS** | 8 package flags + CMS_ENABLED in features.config.ts. Sidebar gated. API routes gated. |
| 5 | Test Ruthlessly | **PARTIAL** | 76 package tests (pure functions). Mutation tests deferred — needs real DB. |
| 6 | Extract Ready | **PASS** | Zero app imports. All side effects via callbacks. Standalone package. |
| 7 | API Everything | **PASS** | 6 API routes: content (list+create), content/[id] (get+update+actions), knowledge, reviews, health. Auth + tenant + feature gate on all. |
| 8 | Log Everything | **PASS** | 28 error codes, v2 builder. API routes use apiLogger.error on all catch blocks. |
| 9 | Learn from Mistakes | **N/A** | No mistakes yet. |
| 10 | Design for Smarter AI | **PASS** | Typed functions, Zod-validated inputs, plain-language UI for human + agent review queue. |
| 11 | Browser Truth | **DEFERRED** | Need E2E smoke test for /dashboard/website/* pages. |
| 12 | Agent-Controllable | **DEFERRED** | Agent tools defined when full API surface is complete (Phase 5). |
| 13 | Test the Seams | **DEFERRED** | Seam test needs real DB: schema → artifact → version → verify lifecycle. |
| 14 | Component Truth | **PASS** | status-badge.test.tsx (12 tests), content-filters.test.tsx (6 tests). |

## Deferred Items — Must Complete Before v1.0 Ship

### R5: Mutation Tests
When Prisma schema is pushed to real DB, write integration tests for:
- `createSchemaType` → verify DB record + event emission
- `createArtifact` → verify DB record + auto-version creation
- `updateArtifact` with body change → verify new version created
- `publishArtifact` → verify status change + publishedAt set
- Full lifecycle: create → update → propose → approve → mark stale → deprecate

### R11: E2E Smoke Test
Create `e2e/cms.smoke.spec.ts` covering:
- Navigate to /dashboard/website/content — page loads, empty state visible
- Navigate to /dashboard/website/health — stats cards render
- Navigate to /dashboard/website/knowledge — schema types listed
- Navigate to /dashboard/website/reviews — "All clear" or pending items

### R12: Agent Tools (Phase 5)
Define typed agent tools when the full API surface exists:
- `cms_create_content`, `cms_update_content`, `cms_publish`
- `cms_list_stale`, `cms_propose_update`, `cms_get_knowledge`
- `cms_check_dependencies`, `cms_refresh_content`

### R13: Seam Tests
When Domus wiring is testable with real DB:
1. Create schema type → create artifact → create version → propose → approve
2. Verify event bus fires at each step
3. Verify verification audit trail is complete
