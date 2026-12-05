// ===========================================
// CMS ARTIFACT ENGINE — Zod Schemas
// ===========================================

import { z } from 'zod';

export const CreateArtifactSchema = z.object({
  contentType: z.enum(['ARTICLE', 'FAQ', 'DOC', 'RELEASE_NOTE', 'PAGE']),
  title: z.string().min(1).max(500),
  slug: z.string().min(1).max(300).regex(/^[a-z0-9][a-z0-9-]*$/, 'Must be lowercase with hyphens'),
  summary: z.string().max(2000).optional(),
  bodyHtml: z.string().optional(),
  bodyJson: z.unknown().optional(),
  authorId: z.string().optional(),
  schemaTypeId: z.string().optional(),
  tags: z.array(z.string()).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const UpdateArtifactSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  summary: z.string().max(2000).optional(),
  bodyHtml: z.string().optional(),
  bodyJson: z.unknown().optional(),
  tags: z.array(z.string()).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  changeNote: z.string().max(500).optional(),
  /** Actor id for version attribution — createArtifact has authorId; updates carry the editor here. */
  changedBy: z.string().optional(),
});

export const CreateVersionSchema = z.object({
  bodyHtml: z.string().optional(),
  bodyJson: z.unknown().optional(),
  changeNote: z.string().max(500).optional(),
  changedBy: z.string().optional(),
});

export type CreateArtifactInput = z.infer<typeof CreateArtifactSchema>;
export type UpdateArtifactInput = z.infer<typeof UpdateArtifactSchema>;
export type CreateVersionInput = z.infer<typeof CreateVersionSchema>;
