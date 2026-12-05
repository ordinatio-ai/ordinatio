// ===========================================
// CMS ARTIFACT ENGINE — Mutations
// ===========================================
// Create, update, publish, and archive content.
// Every update auto-creates a version. Content
// stores rich text HTML + optional structured JSON.
//
// Split (Task #79/W18C, Rule 1) into two mutation families kept in their
// own files — ./artifact-create-update.ts (draft lifecycle: create/update)
// and ./artifact-publish-archive.ts (status transitions: publish/archive) —
// with shared types/helpers in ./artifact-mutation-shared.ts. Re-exported
// here so every existing import of './artifact-mutations' (index.ts,
// artifact-mutations.test.ts) keeps working unchanged.
// ===========================================

export { createArtifact, updateArtifact } from './artifact-create-update';
export { publishArtifact, archiveArtifact } from './artifact-publish-archive';
