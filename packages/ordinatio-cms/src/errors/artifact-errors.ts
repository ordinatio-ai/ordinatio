// ===========================================
// CMS ARTIFACT ERRORS (CMS_120-CMS_156)
// ===========================================

import type { CmsErrorDef } from './types';

export const ARTIFACT_ERRORS: Record<string, CmsErrorDef> = {
  CMS_120: {
    code: 'CMS_120',
    file: 'artifacts/artifact-mutations.ts',
    function: 'createArtifact',
    severity: 'high',
    recoverable: true,
    description: 'Failed to create content.',
    diagnosis: [
      { step: 'Check DB', check: 'Verify DATABASE_URL is reachable' },
      { step: 'Check schema', check: 'Ensure CmsArtifact table exists' },
    ],
  },
  CMS_121: {
    code: 'CMS_121',
    file: 'artifacts/artifact-mutations.ts + agent/agent-proposals.ts',
    function: 'createArtifact / proposeNewContent',
    severity: 'medium',
    recoverable: true,
    description: 'Content slug already exists for this content type in this organization.',
    diagnosis: [
      { step: 'Check slug', check: 'Use a unique slug or update the existing content' },
      { step: 'Which emitter?', check: 'createArtifact (direct create) and proposeNewContent (agent proposal, W6A) both map the slug @@unique P2002 here — scoped to the create alone, so a version/event P2002 is CMS_260 infra, not this' },
    ],
  },
  CMS_122: {
    code: 'CMS_122',
    file: 'artifacts/artifact-mutations.ts',
    function: 'updateArtifact',
    severity: 'high',
    recoverable: true,
    description: 'Failed to update content.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure (a missing/cross-org id is CMS_123, not this)' },
    ],
  },
  CMS_123: {
    code: 'CMS_123',
    file: 'artifacts/artifact-mutations.ts',
    function: 'updateArtifact',
    severity: 'medium',
    recoverable: false,
    description: 'Content not found.',
    diagnosis: [
      { step: 'Check ID', check: 'Verify the content ID is correct' },
    ],
  },
  CMS_124: {
    code: 'CMS_124',
    file: 'artifacts/artifact-mutations.ts',
    function: 'publishArtifact',
    severity: 'medium',
    recoverable: true,
    description: 'Failed to publish content.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure (not-found is CMS_123; the deprecated-status refusal is CMS_126)' },
    ],
  },
  CMS_125: {
    code: 'CMS_125',
    file: 'artifacts/artifact-mutations.ts',
    function: 'archiveArtifact',
    severity: 'medium',
    recoverable: true,
    description: 'Failed to archive content.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure (a missing/cross-org id is CMS_123, not this)' },
    ],
  },
  CMS_126: {
    code: 'CMS_126',
    file: 'artifacts/artifact-mutations.ts',
    function: 'publishArtifact',
    severity: 'low',
    recoverable: true,
    description: 'Cannot publish deprecated content.',
    diagnosis: [
      { step: 'Check status', check: 'DEPRECATED content is archived — restore it (status back to DRAFT) before publishing. Infra failures on this path are CMS_124, not this.' },
    ],
  },
  CMS_131: {
    code: 'CMS_131',
    file: 'artifacts/artifact-queries.ts',
    function: 'getArtifact',
    severity: 'medium',
    recoverable: false,
    description: 'Content not found.',
    diagnosis: [
      { step: 'Check ID', check: 'Verify the content ID is correct' },
    ],
  },
  CMS_132: {
    code: 'CMS_132',
    file: 'artifacts/artifact-queries.ts',
    function: 'getArtifactBySlug',
    severity: 'medium',
    recoverable: false,
    description: 'Content not found for the given slug.',
    diagnosis: [
      { step: 'Check slug', check: 'Verify the slug and content type combination' },
    ],
  },
  CMS_133: {
    code: 'CMS_133',
    file: 'artifacts/artifact-queries.ts',
    function: 'listArtifacts',
    severity: 'high',
    recoverable: true,
    description: 'Failed to list content.',
    diagnosis: [
      { step: 'Check DB', check: 'Verify DATABASE_URL is reachable' },
    ],
  },
  CMS_150: {
    code: 'CMS_150',
    file: 'artifacts/artifact-versions.ts',
    function: 'createVersion',
    severity: 'high',
    recoverable: true,
    description: 'Failed to create content version.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure (a missing/cross-org artifact is CMS_155, not this)' },
    ],
  },
  CMS_151: {
    code: 'CMS_151',
    file: 'artifacts/artifact-versions.ts',
    function: 'getVersions',
    severity: 'high',
    recoverable: true,
    description: 'Failed to list content versions.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure (a missing/cross-org artifact returns an empty list, never this)' },
    ],
  },
  CMS_152: {
    code: 'CMS_152',
    file: 'artifacts/artifact-versions.ts',
    function: 'getVersion',
    severity: 'medium',
    recoverable: false,
    description: 'Content version not found.',
    diagnosis: [
      { step: 'Check version', check: 'Verify the version number exists for this content' },
    ],
  },
  CMS_153: {
    code: 'CMS_153',
    file: 'artifacts/artifact-versions.ts',
    function: 'rollbackToVersion',
    severity: 'high',
    recoverable: true,
    description: 'Failed to rollback to version.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — Prisma error code or connection failure (missing target version is CMS_152; missing/cross-org artifact is CMS_155; the deprecated refusal is CMS_156)' },
    ],
  },
  CMS_154: {
    code: 'CMS_154',
    file: 'artifacts/artifact-versions.ts',
    function: 'getVersion',
    severity: 'medium',
    recoverable: true,
    description: 'Failed to fetch content version.',
    diagnosis: [
      { step: 'Read the underlying error', check: 'context.error — connection failure or Prisma error code (a missing version is CMS_152, not this)' },
    ],
  },
  CMS_155: {
    code: 'CMS_155',
    file: 'artifacts/artifact-versions.ts',
    function: 'createVersion / rollbackToVersion',
    severity: 'medium',
    recoverable: true,
    description: 'Content not found under the caller organization for a version operation.',
    diagnosis: [
      { step: 'Check the artifact id', check: 'CmsArtifact with that id must exist AND carry the caller organizationId — a cross-org id correctly reads as not-found here' },
    ],
  },
  CMS_156: {
    code: 'CMS_156',
    file: 'artifacts/artifact-versions.ts',
    function: 'createVersion (via options.refuseStatuses)',
    severity: 'low',
    recoverable: true,
    description: 'A version write was refused because the artifact is in a refused status — the caller passed a status precondition (createVersion options.refuseStatuses), checked on the in-transaction read. Today the only caller is rollbackToVersion refusing a DEPRECATED artifact; the code/mechanism is shared by any future status precondition.',
    diagnosis: [
      { step: 'Check status', check: 'the write named this status in refuseStatuses; e.g. DEPRECATED content is archived — restore it before rolling back. Infra failures on this path are CMS_153, not this.' },
    ],
  },
};
